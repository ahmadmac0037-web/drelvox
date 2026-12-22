"""Custom Urdu character frontend. Own code, no phonemizer/Unidecode/eSpeak."""
import unicodedata, re
URDU = "اآبپتٹثجچحخدڈذرڑزژسشصضطظعغفقکگلمنوہھےیےؤئء"
DIACRITICS = "ًٌٍَُِّْٰٓٔ"
PUNCT = "۔،؟!؛:«»()\"'-.…"
LATIN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
DIGITS = "0123456789۰۱۲۳۴۵۶۷۸۹"
SPECIALS = " \u200c\u200d"  # space ZWNJ ZWJ
# "ں" (noon ghunna U+06BA) appended at the END so all pre-existing symbol IDs
# stay unchanged (validated ONNX parity depends on stable IDs). Fix 2026-12-22:
# it was missing entirely, so میں/ہیں/ہوں/دونوں encoded as <unk>.
SYMBOLS = ["<pad>","<unk>"] + list(URDU) + list(DIACRITICS) + list(PUNCT) + list(LATIN) + list(DIGITS) + list(SPECIALS) + ["ں"]
SYM2ID = {s:i for i,s in enumerate(SYMBOLS)}
_SYM_SET = frozenset(SYMBOLS)
_DIGIT_RE = re.compile(r"\d")
_ASCII_LETTER_RE = re.compile(r"[A-Za-z]")
# ة/ۃ/ۀ/ۂ/ە -> ہ (ۃ itself is not in SYMBOLS and encoded as <unk> before)
VARIANTS = {"ك":"ک","ڪ":"ک","ي":"ی","ه":"ہ","ة":"ہ","ۃ":"ہ","ۀ":"ہ","ۂ":"ہ",
            "ە":"ہ","ى":"ی","ٱ":"ا","ٲ":"ا","ٳ":"ا","أ":"ا","إ":"ا","ۓ":"ے"}
TECH = {"APK":"اے پی کے","Mac":"میک","AI":"اے آئی","backup":"بیک اپ","settings":"سیٹنگز","Android":"اینڈرائیڈ","USB":"یو ایس بی"}
# pronunciation hints: diacritized overrides for ambiguous words
HINTS = {"علم":"عِلْم","عمل":"عَمَل","ملک":"مُلْک"}
# Roman Urdu -> Urdu script, common-words dictionary (added 2026-12-22).
# Dictionary-only by design: unknown Latin words (English etc.) pass through
# as Latin tokens instead of being mangled by guessed transliteration.
# Keys are lowercase; matching is case-insensitive. TECH terms run first.
ROMAN = {
 # greetings / names / places
 "assalam":"السلام","alaikum":"علیکم","salam":"سلام","shukriya":"شکریہ",
 "mehrbani":"مہربانی","khuda":"خدا","hafiz":"حافظ","allah":"اللہ",
 "inshallah":"ان شاء اللہ","mashallah":"ماشاء اللہ","alhamdulillah":"الحمدللہ",
 "pakistan":"پاکستان","islamabad":"اسلام آباد","karachi":"کراچی","lahore":"لاہور",
 "ahmad":"احمد","drelvox":"ڈریلووکس","darul":"دار","hukumat":"حکومت",
 "urdu":"اردو","test":"ٹیسٹ",
 # pronouns / possessives
 "main":"میں","mein":"میں","ma":"میں","hum":"ہم","tum":"تم","aap":"آپ","ap":"آپ",
 "mera":"میرا","meri":"میری","mere":"میرے","tera":"تیرا","hamara":"ہمارا",
 "apka":"آپ کا","aapka":"آپ کا","apki":"آپ کی","aapki":"آپ کی",
 "mujhe":"مجھے","mujh":"مجھ","tujhe":"تجھے","humein":"ہمیں",
 "aapko":"آپ کو","apko":"آپ کو","unko":"ان کو","inko":"ان کو",
 "isko":"اس کو","usko":"اس کو","koi":"کوئی","kuch":"کچھ","sab":"سب",
 "har":"ہر","kisi":"کسی","sabhi":"سبھی",
 # demonstratives / connectors / particles
 "ye":"یہ","yeh":"یہ","wo":"وہ","woh":"وہ","is":"اس","us":"اس","in":"ان","un":"ان",
 "jo":"جو","jab":"جب","tab":"تب","aur":"اور","ur":"اور","lekin":"لیکن","magar":"مگر",
 "kyunki":"کیونکہ","agar":"اگر","to":"تو","bhi":"بھی","hi":"ہی","na":"نہ",
 "nahi":"نہیں","nahin":"نہیں","mat":"مت","sirf":"صرف","bas":"بس","phir":"پھر",
 "ab":"اب","abhi":"ابھی","aaj":"آج","kal":"کل","parso":"پرسوں","pehle":"پہلے",
 "baad":"بعد","saath":"ساتھ","liye":"لیے","lye":"لیے","wala":"والا","wali":"والی",
 "walay":"والے","ka":"کا","ki":"کی","ke":"کے","ko":"کو","se":"سے","sa":"سے",
 "par":"پر","tak":"تک","ne":"نے",
 # question words
 "kya":"کیا","kia":"کیا","kab":"کب","kahan":"کہاں","kyun":"کیوں","kaise":"کیسے",
 "kitna":"کتنا","kitni":"کتنی","kaun":"کون","kis":"کس",
 # be / aux verbs
 "hai":"ہے","ha":"ہے","hain":"ہیں","hn":"ہیں","hoon":"ہوں","ho":"ہو",
 "tha":"تھا","thi":"تھی","thay":"تھے","ga":"گا","gi":"گی","gay":"گے",
 "hoga":"ہوگا","hogi":"ہوگی","honge":"ہوں گے","hona":"ہونا","hota":"ہوتا",
 "hoti":"ہوتی","hote":"ہوتے","raha":"رہا","rahi":"رہی","rahe":"رہے",
 "chahiye":"چاہیے","chahye":"چاہیے","sakta":"سکتا","sakti":"سکتی","sakte":"سکتے",
 # common verbs
 "karo":"کرو","kro":"کرو","karna":"کرنا","kiya":"کیا","kar":"کر","kr":"کر",
 "karte":"کرتے","karta":"کرتا","karti":"کرتی","karenge":"کریں گے",
 "jao":"جاؤ","jana":"جانا","gaya":"گیا","gayi":"گئی","aao":"آؤ","aana":"آنا",
 "aaya":"آیا","aayi":"آئی","dekho":"دیکھو","dekha":"دیکھا","suno":"سنو",
 "bolo":"بولو","batao":"بتاؤ","bataya":"بتایا","samjho":"سمجھو","samajh":"سمجھ",
 "chalo":"چلو","ruko":"رکو","kholo":"کھولو","band":"بند","shuru":"شروع",
 "khatam":"ختم","milna":"ملنا","mila":"ملا","mili":"ملی","mile":"ملے",
 "lena":"لینا","liya":"لیا","dena":"دینا","diya":"دیا","bhejo":"بھیجو",
 "bheja":"بھیجا","rakho":"رکھو","rakha":"رکھا",
 # common nouns
 "kaam":"کام","baat":"بات","din":"دن","raat":"رات","subah":"صبح","shaam":"شام",
 "waqt":"وقت","saal":"سال","mahina":"مہینہ","hafta":"ہفتہ","ghanta":"گھنٹہ",
 "minute":"منٹ","paisa":"پیسہ","paise":"پیسے","rupay":"روپے","ghar":"گھر",
 "sheher":"شہر","mulk":"ملک","log":"لوگ","dost":"دوست","bhai":"بھائی",
 "behan":"بہن","ammi":"امی","abbu":"ابو","naam":"نام","number":"نمبر",
 "phone":"فون","mobile":"موبائل","computer":"کمپیوٹر","file":"فائل",
 "files":"فائلیں","app":"ایپ","website":"ویب سائٹ","download":"ڈاؤن لوڈ",
 "install":"انسٹال","update":"اپڈیٹ","version":"ورژن","voice":"آواز",
 "awaz":"آواز","awaaz":"آواز","jawab":"جواب","sawal":"سوال","masla":"مسئلہ",
 "mushkil":"مشکل","asaan":"آسان","aasan":"آسان",
 # adjectives / adverbs
 "theek":"ٹھیک","sahi":"صحیح","galat":"غلط","ghalat":"غلط","acha":"اچھا",
 "achha":"اچھا","accha":"اچھا","bura":"برا","bara":"بڑا","bada":"بڑا",
 "badi":"بڑی","chota":"چھوٹا","naya":"نیا","nayi":"نئی","purana":"پرانا",
 "pehla":"پہلا","doosra":"دوسرا","dusra":"دوسرا","teesra":"تیسرا",
 "bohat":"بہت","boht":"بہت","zyada":"زیادہ","kam":"کم","thoda":"تھوڑا",
 "thora":"تھوڑا","bilkul":"بالکل","zaroor":"ضرور","shayad":"شاید",
 "jaldi":"جلدی","dheere":"دھیرے","ahista":"آہستہ","kabhi":"کبھی",
 "hamesha":"ہمیشہ","aksar":"اکثر",
 # roman number words
 "ek":"ایک","do":"دو","teen":"تین","chaar":"چار","paanch":"پانچ","chhe":"چھ",
 "saat":"سات","aath":"آٹھ","nau":"نو","das":"دس","gyarah":"گیارہ",
 "barah":"بارہ","bees":"بیس","tees":"تیس","chalees":"چالیس","pachaas":"پچاس",
 "sau":"سو","hazaar":"ہزار","lakh":"لاکھ","crore":"کروڑ",
 # roman + english ordinal words (masculine/feminine/oblique forms)
 "pehli":"پہلی","doosri":"دوسری","dusri":"دوسری","doosray":"دوسرے","dusray":"دوسرے",
 "teesri":"تیسری","teesray":"تیسرے","chautha":"چوتھا","choutha":"چوتھا",
 "chauthi":"چوتھی","chouthi":"چوتھی","panchwan":"پانچواں","panchvi":"پانچویں",
 "chhata":"چھٹا","chhati":"چھٹی","saatwan":"ساتواں","saatvi":"ساتویں",
 "aathwan":"آٹھواں","aathvi":"آٹھویں","nawan":"نواں","navi":"نویں",
 "daswan":"دسواں","dasvi":"دسویں","gyarahwan":"گیارہواں","gyarahvi":"گیارہویں",
 "barahwan":"بارہواں","barahvi":"بارہویں","beeswan":"بیسواں","beesvi":"بیسویں",
 "first":"پہلا","second":"دوسرا","third":"تیسرا","fourth":"چوتھا",
 "fifth":"پانچواں","sixth":"چھٹا","seventh":"ساتواں","eighth":"آٹھواں",
 "ninth":"نواں","tenth":"دسواں","eleventh":"گیارہواں","twelfth":"بارہواں",
 "twentieth":"بیسواں","thirtieth":"تیسواں","hundredth":"سوواں",
}
ROMAN.update({
 # family / people / body
 "walid":"والد","walida":"والدہ","beta":"بیٹا","beti":"بیٹی","bacha":"بچہ",
 "bachay":"بچے","aadmi":"آدمی","aurat":"عورت","larka":"لڑکا","larki":"لڑکی",
 "sar":"سر","aankh":"آنکھ","aankhein":"آنکھیں","kaan":"کان","haath":"ہاتھ",
 "pair":"پاؤں","dil":"دل","zindagi":"زندگی","sehat":"صحت","bimari":"بیماری",
 "dawa":"دوا","doctor":"ڈاکٹر","hospital":"ہسپتال",
 # time / days / weather
 "peer":"پیر","mangal":"منگل","budh":"بدھ","jumerat":"جمعرات","jumma":"جمعہ",
 "hafta":"ہفتہ","itwar":"اتوار","mosam":"موسم","mausam":"موسم","barish":"بارش",
 "garmi":"گرمی","sardi":"سردی","hawa":"ہوا","dhoop":"دھوپ","chaand":"چاند",
 "sooraj":"سورج","aasmaan":"آسمان","zameen":"زمین",
 # food / home / daily
 "khana":"کھانا","pani":"پانی","chai":"چائے","doodh":"دودھ","roti":"روٹی",
 "cheeni":"چینی","aata":"آٹا","chawal":"چاول",
 "chawal":"چاول","ghar":"گھر","kamra":"کمرہ","darwaza":"دروازہ","bazaar":"بازار",
 "dukan":"دکان","school":"اسکول","kitaab":"کتاب","kitab":"کتاب","daftar":"دفتر",
 "sadak":"سڑک","gari":"گاڑی","gaari":"گاڑی","safar":"سفر","manzil":"منزل",
 # more verbs
 "parho":"پڑھو","likho":"لکھو","khelo":"کھیلو","so":"سو","jago":"جاگو",
 "utho":"اٹھو","baitho":"بیٹھو","khao":"کھاؤ","piyo":"پیو","socho":"سوچو",
 "poocho":"پوچھو","pucho":"پوچھو","dhoondo":"ڈھونڈو","dhundo":"ڈھونڈو",
 "banao":"بناؤ","banaya":"بنایا","chalao":"چلاؤ","chalaya":"چلایا",
 "khareedo":"خریدو","becho":"بیچو","kamao":"کماؤ","bachao":"بچاؤ",
 "seekho":"سیکھو","sikhao":"سکھاؤ","parhaya":"پڑھایا","samjhaya":"سمجھایا",
 "bhool":"بھول","yaad":"یاد","intezar":"انتظار","koshish":"کوشش",
 "madad":"مدد","khidmat":"خدمت","mehnat":"محنت","kamyabi":"کامیابی",
 "nakami":"ناکامی","khushi":"خوشی","gham":"غم","mohabbat":"محبت","nafrat":"نفرت",
 # adjectives / adverbs more
 "khush":"خوش","udaas":"اداس","thaka":"تھکا","bhooka":"بھوکا","pyasa":"پیاسا",
 "mazboot":"مضبوط","kamzor":"کمزور","tez":"تیز","sust":"سست","saaf":"صاف",
 "ganda":"گندا","khoobsurat":"خوبصورت","zaroori":"ضروری","mumkin":"ممکن",
 "namumkin":"ناممکن","asal":"اصل","asli":"اصلی","nakli":"نقلی","sacha":"سچا",
 "jhoota":"جھوٹا","akela":"اکیلا","saara":"سارا","saari":"ساری","poora":"پورا",
 "poori":"پوری","aadha":"آدھا","khaali":"خالی","bhara":"بھرا","naya":"نیا",
 "qareeb":"قریب","door":"دور","upar":"اوپر","neeche":"نیچے","andar":"اندر",
 "bahar":"باہر","saamne":"سامنے","peechay":"پیچھے","daayein":"دائیں","baayein":"بائیں",
 "idhar":"ادھر","udhar":"ادھر","yahan":"یہاں","wahan":"وہاں","jahan":"جہاں",
 # tech / work more
 "screen":"اسکرین","button":"بٹن","password":"پاس ورڈ","account":"اکاؤنٹ",
 "email":"ای میل","message":"پیغام","video":"ویڈیو","photo":"تصویر",
 "tasveer":"تصویر","camera":"کیمرہ","mic":"مائیک","speaker":"اسپیکر",
 "internet":"انٹرنیٹ","wifi":"وائی فائی","charge":"چارج","battery":"بیٹری",
 "error":"خرابی","problem":"مسئلہ","solution":"حل","hal":"حل","tareeqa":"طریقہ",
 "tariqa":"طریقہ","setting":"سیٹنگ","option":"آپشن","feature":"فیچر",
 "tayyar":"تیار","dabao":"دباؤ","haal":"حال","bhoolna":"بھولنا","free":"مفت","muft":"مفت","qeemat":"قیمت","price":"قیمت","payment":"ادائیگی",
 "order":"آرڈر","customer":"گاہک","user":"صارف","support":"سپورٹ",
})
# English loanwords commonly spoken in Pakistani Urdu (added 2026-12-22):
# discount/kilo/online/video-type words previously passed through as Latin
# tokens. Urdu-script spellings follow everyday Pakistani usage. Still
# dictionary-only: unknown English words pass through unmangled.
ROMAN.update({
 # shopping / money / business
 "discount":"ڈسکاؤنٹ","sale":"سیل","offer":"آفر","offers":"آفرز",
 "shopping":"شاپنگ","market":"مارکیٹ","delivery":"ڈیلیوری","service":"سروس",
 "services":"سروسز","company":"کمپنی","business":"بزنس","bank":"بینک",
 "card":"کارڈ","cash":"کیش","credit":"کریڈٹ","debit":"ڈیبٹ","loan":"لون",
 "salary":"تنخواہ","budget":"بجٹ","plan":"پلان","project":"پراجیکٹ",
 "team":"ٹیم","meeting":"میٹنگ","office":"دفتر","total":"ٹوٹل",
 # units / measures
 "kilo":"کلو","gram":"گرام","liter":"لیٹر","litre":"لیٹر","meter":"میٹر",
 "kilometer":"کلومیٹر","second":"سیکنڈ","seconds":"سیکنڈ","hour":"گھنٹہ",
 "hours":"گھنٹے","percent":"فیصد","dozen":"درجن",
 # internet / social / media
 "online":"آن لائن","offline":"آف لائن","audio":"آڈیو","channel":"چینل",
 "channels":"چینلز","subscribe":"سبسکرائب","like":"لائک","likes":"لائکس",
 "share":"شیئر","comment":"کمنٹ","comments":"کمنٹس","follow":"فالو",
 "live":"لائیو","stream":"اسٹریم","upload":"اپ لوڈ","link":"لنک",
 "links":"لنکس","click":"کلک","login":"لاگ ان","logout":"لاگ آؤٹ",
 "code":"کوڈ","data":"ڈیٹا","memory":"میموری","storage":"اسٹوریج",
 "software":"سافٹ ویئر","hardware":"ہارڈ ویئر","keyboard":"کی بورڈ",
 "mouse":"ماؤس","laptop":"لیپ ٹاپ","tablet":"ٹیبلیٹ","charger":"چارجر",
 "cable":"کیبل","network":"نیٹ ورک","server":"سرور","cloud":"کلاؤڈ",
 "game":"گیم","games":"گیمز","player":"پلیئر","music":"میوزک",
 "song":"گانا","movie":"فلم","news":"نیوز","google":"گوگل",
 "youtube":"یوٹیوب","facebook":"فیس بک","whatsapp":"واٹس ایپ",
 "instagram":"انسٹاگرام","tiktok":"ٹک ٹاک","twitter":"ٹوئٹر",
 "call":"کال","note":"نوٹ","copy":"کاپی","print":"پرنٹ","scan":"اسکین",
 "record":"ریکارڈ","save":"سیو","delete":"ڈیلیٹ","edit":"ایڈٹ",
 "search":"سرچ","videos":"ویڈیوز","photos":"تصاویر",
 # travel / daily life
 "ticket":"ٹکٹ","hotel":"ہوٹل","restaurant":"ریسٹورنٹ","menu":"مینیو",
 "bus":"بس","train":"ٹرین","flight":"فلائٹ","airport":"ایئرپورٹ",
 "petrol":"پیٹرول","diesel":"ڈیزل","electric":"الیکٹرک","gas":"گیس",
 "bill":"بل","tax":"ٹیکس","police":"پولیس","court":"عدالت",
 "class":"کلاس","exam":"امتحان","result":"نتیجہ","degree":"ڈگری",
 "job":"نوکری","interview":"انٹرویو","training":"ٹریننگ","course":"کورس",
})
# More everyday Pakistani Urdu (added 2026-12-22): kharcha/wazan-type words
# were passing through as Latin tokens, so an Urdu voice would spell/skip
# them. Ambiguous Roman forms deliberately left out (aam = mango/common,
# sher = verse/lion, pal, chain) rather than guessing a meaning.
ROMAN.update({
 # money / kharcha / wazan
 "kharcha":"خرچہ","kharch":"خرچ","wazan":"وزن","sasta":"سستا","mehnga":"مہنگا",
 "mehngai":"مہنگائی","aamdani":"آمدنی","amdani":"آمدنی","tankhwah":"تنخواہ",
 "karz":"قرض","qarz":"قرض","udhaar":"ادھار","bachat":"بچت","munafa":"منافع",
 "nuqsan":"نقصان","faida":"فائدہ","hisaab":"حساب","hisab":"حساب",
 "parchi":"پرچی","raseed":"رسید","muawza":"معاوضہ","kiraya":"کرایہ",
 "kiraaya":"کرایہ","khurak":"خوراک","libaas":"لباس","kapray":"کپڑے",
 "kapra":"کپڑا","joota":"جوتا","jootay":"جوتے","ghari":"گھڑی",
 "angothi":"انگوٹھی","sona":"سونا","chandi":"چاندی","heera":"ہیرا","moti":"موتی",
 "rupiya":"روپیہ","sikka":"سکہ","khula":"کھلا","baki":"باقی","sood":"سود",
 # deen / daily life
 "sham":"شام","dopahar":"دوپہر","sehri":"سحری","iftari":"افطاری",
 "namaz":"نماز","roza":"روزہ","zakat":"زکات","sadqa":"صدقہ","dua":"دعا",
 "gunah":"گناہ","neki":"نیکی","jannat":"جنت","jahannum":"جہنم","masjid":"مسجد",
 "mulla":"ملا","imam":"امام","quran":"قرآن","hadees":"حدیث","deen":"دین",
 "duniya":"دنیا","aakhirat":"آخرت",
 # parhai / hunar
 "parhai":"پڑھائی","likhai":"لکھائی","ustaad":"استاد","shagird":"شاگرد",
 "talib":"طالب","ilm":"علم","hunar":"ہنر","maharat":"مہارت","tajurba":"تجربہ",
 "mashq":"مشق","imtehan":"امتحان","nateeja":"نتیجہ","kamyab":"کامیاب",
 "nakaam":"ناکام","lagan":"لگن","shauq":"شوق","dilchaspi":"دلچسپی",
 # sehat / jism
 "beemari":"بیماری","ilaaj":"علاج","dawaai":"دوائی","mareez":"مریض",
 "dard":"درد","bukhaar":"بخار","khansi":"کھانسی","zukaam":"زکام","pait":"پیٹ",
 "kamar":"کمر","gardan":"گردن","baazu":"بازو","taang":"ٹانگ","ghutna":"گھٹنا",
 "ungli":"انگلی","naakhun":"ناخن","baal":"بال","daant":"دانت","munh":"منہ",
 "naak":"ناک","galla":"گلا","seena":"سینہ","peeth":"پیٹھ","khoon":"خون",
 "haddi":"ہڈی","jild":"جلد","pasina":"پسینہ","thakawat":"تھکاوٹ",
 "neend":"نیند","khwab":"خواب","bhook":"بھوک","pyaas":"پیاس","qad":"قد",
 "umar":"عمر","umr":"عمر","paidaish":"پیدائش","maut":"موت","janaza":"جنازہ",
 "qabar":"قبر","qabristan":"قبرستان",
 # khana peena
 "khaana":"کھانا","peena":"پینا","nashta":"ناشتہ","mehmaan":"مہمان",
 "mezbaan":"میزبان","dawat":"دعوت","shaadi":"شادی","byah":"بیاہ",
 "talaaq":"طلاق","rishta":"رشتہ","mangni":"منگنی","walima":"ولیمہ",
 "baraat":"بارات","dulha":"دولھا","dulhan":"دلہن","gosht":"گوشت",
 "murgi":"مرغی","machli":"مچھلی","anda":"انڈا","anday":"انڈے","sabzi":"سبزی",
 "phal":"پھل","kela":"کیلا","seb":"سیب","angoor":"انگور","tarbooz":"تربوز",
 "khajoor":"کھجور","badam":"بادام","akhrot":"اخروٹ","namak":"نمک",
 "mirch":"مرچ","masala":"مصالحہ","haldi":"ہلدی","adrak":"ادرک",
 "lehsun":"لہسن","pyaaz":"پیاز","tamatar":"ٹماٹر","aalu":"آلو","gajar":"گاجر",
 "matar":"مٹر","daal":"دال","besan":"بیسن","maida":"میدہ","ghee":"گھی",
 "makhan":"مکھن","dahi":"دہی","lassi":"لسی","sharbat":"شربت","juice":"جوس",
 "coffee":"کافی",
 # ghar / jagah
 "makan":"مکان","kitchen":"کچن","bathroom":"باتھ روم","chhat":"چھت",
 "deewar":"دیوار","khidki":"کھڑکی","parda":"پردہ","parde":"پردے","farsh":"فرش",
 "mez":"میز","kursi":"کرسی","palang":"پلنگ","bistar":"بستر","takiya":"تکیہ",
 "kambal":"کمبل","toliya":"تولیہ","sabun":"صابن","shampoo":"شیمپو",
 "raasta":"راستہ","pul":"پل","chowk":"چوک","gali":"گلی","mohalla":"محلہ",
 "ilaqa":"علاقہ","zila":"ضلع","sooba":"صوبہ","sarhad":"سرحد","darya":"دریا",
 "samandar":"سمندر","jheel":"جھیل","pahaar":"پہاڑ","maidan":"میدان",
 "jangal":"جنگل","darakht":"درخت","phool":"پھول","beej":"بیج","fasal":"فصل",
 "khet":"کھیت","kheton":"کھیتوں","baagh":"باغ","barf":"برف","aandhi":"آندھی",
 "toofan":"طوفان","bijli":"بجلی","garaj":"گرج","chamak":"چمک","badal":"بادل",
 "kohra":"کہر","chhaon":"چھاؤں","saaya":"سایہ",
 # kaam kaaj
 "kaaj":"کاج","nokri":"نوکری","karobar":"کاروبار","tijarat":"تجارت",
 "dukaan":"دکان","godam":"گودام","factory":"فیکٹری","mazdoor":"مزدور",
 "karkhana":"کارخانہ","chhutti":"چھٹی","overtime":"اوور ٹائم","tarraqi":"ترقی",
 "yaar":"یار","saathi":"ساتھی","humsaya":"ہمسایہ","padosi":"پڑوسی",
 "rishtedaar":"رشتہ دار","khandan":"خاندان","baradari":"برادری","qaum":"قوم",
 "biradari":"برادری","mard":"مرد","buddha":"بوڑھا","budhi":"بوڑھی",
 "jawan":"جوان",
 # jazbaat / samaj
 "ghum":"غم","udaasi":"اداسی","fikar":"فکر","pareshani":"پریشانی",
 "tension":"ٹینشن","gussa":"غصہ","narazgi":"ناراضی","maafi":"معافی",
 "sharm":"شرم","haya":"حیا","izzat":"عزت","beizzati":"بے عزتی",
 "shohrat":"شہرت","badnami":"بدنامی","sach":"سچ","jhoot":"جھوٹ",
 "dhoka":"دھوکا","fareb":"فریب","chori":"چوری","dakaiti":"ڈکیتی",
 "qatal":"قتل","jurm":"جرم","saza":"سزا","qaid":"قید","zamanat":"ضمانت",
 "wakeel":"وکیل","judge":"جج","adalat":"عدالت","thana":"تھانہ","sipahi":"سپاہی",
 "khayal":"خیال","soch":"سوچ","aqal":"عقل","hosh":"ہوش","josh":"جوش",
 "sabr":"صبر","shukar":"شکر","qanaat":"قناعت","lalach":"لالچ","hasad":"حسد",
 "jalan":"جلن","takabbur":"تکبر","ghuroor":"غرور","shor":"شور",
 "khamoshi":"خاموشی","geet":"گیت","naghma":"نغمہ","shayari":"شاعری",
 "ghazal":"غزل","nazm":"نظم","kahani":"کہانی","afsana":"افسانہ","novel":"ناول",
 "drama":"ڈراما","film":"فلم","serial":"سیریل",
 # khel
 "khel":"کھیل","khiladi":"کھلاڑی","match":"میچ","jeet":"جیت","haar":"ہار",
 "muqabla":"مقابلہ","inaam":"انعام","trophy":"ٹرافی","medal":"میڈل",
 "captain":"کپتان","coach":"کوچ","referee":"ریفری",
 # cheez / zaroorat / baat
 "cheez":"چیز","cheezain":"چیزیں","samaan":"سامان","saaman":"سامان",
 "asbaab":"اسباب","zaroorat":"ضرورت","majboori":"مجبوری","aasani":"آسانی",
 "sahulat":"سہولت","takleef":"تکلیف","araam":"آرام","sukoon":"سکون",
 "guftagu":"گفتگو","behes":"بحث","jhagra":"جھگڑا","sulah":"صلح",
 "samjhota":"سمجھوتہ","waada":"وعدہ","qasam":"قسم","irada":"ارادہ",
 "faisla":"فیصلہ","mashwara":"مشورہ","raaye":"رائے","raye":"رائے",
 "tajweez":"تجویز","lamha":"لمحہ","tareekh":"تاریخ","calendar":"کیلنڈر",
 "matlab":"مطلب","yani":"یعنی","maslan":"مثلاً","misal":"مثال","misaal":"مثال",
 "wajah":"وجہ","sabab":"سبب","natija":"نتیجہ","asar":"اثر","asraat":"اثرات",
 "khabar":"خبر","khabrein":"خبریں","maloom":"معلوم","maloomat":"معلومات",
 "pata":"پتہ","shak":"شک","yaqeen":"یقین","gumaan":"گمان","andaza":"اندازہ",
 "andaz":"انداز","andaaz":"انداز","andaaza":"اندازہ","hasil":"حاصل",
 # pronouns / connectors more
 "tumhara":"تمہارا","tumhari":"تمہاری","tumhare":"تمہارے","hamari":"ہماری",
 "hamare":"ہمارے","unka":"ان کا","unki":"ان کی","unke":"ان کے","inka":"ان کا",
 "inki":"ان کی","inke":"ان کے","iska":"اس کا","iski":"اس کی","iske":"اس کے",
 "uska":"اس کا","uski":"اس کی","uske":"اس کے","teri":"تیری","tere":"تیرے",
 "apne":"اپنے","apna":"اپنا","apni":"اپنی","khud":"خود","sabko":"سب کو",
 "sabne":"سب نے","warna":"ورنہ","isliye":"اس لیے","isiliye":"اسی لیے",
 "taham":"تاہم","albata":"البتہ","halanke":"حالانکہ","jabke":"جبکہ",
 "taake":"تاکہ","jese":"جیسے","jaise":"جیسے","wese":"ویسے","waise":"ویسے",
 "ese":"ایسے","aise":"ایسے","kitne":"کتنے","konsa":"کون سا","konsi":"کون سی",
 "konse":"کون سے","kidhar":"کدھر","kahin":"کہیں","kyunke":"کیونکہ",
 # verbs more
 "lagta":"لگتا","lagti":"لگتی","lagte":"لگتے","laga":"لگا","lagi":"لگی",
 "lage":"لگے","lagna":"لگنا","gaye":"گئے","gayin":"گئیں","aaye":"آئے",
 "aayin":"آئیں","karein":"کریں","karoon":"کروں","karoge":"کرو گے",
 "rehna":"رہنا","rehta":"رہتا","rehti":"رہتی","rehte":"رہتے","chahta":"چاہتا",
 "chahti":"چاہتی","chahte":"چاہتے","chaho":"چاہو","bolna":"بولنا",
 "bolta":"بولتا","sunna":"سننا","sunta":"سنتا","dekhna":"دیکھنا",
 "dekhta":"دیکھتا","dekhte":"دیکھتے","jata":"جاتا","jati":"جاتی","jate":"جاتے",
 "aati":"آتی","aate":"آتے","khata":"کھاتا","peeta":"پیتا",
 "sota":"سوتا","jagta":"جاگتا","hasta":"ہنستا","rota":"روتا",
 "muskurahat":"مسکراہٹ","hansi":"ہنسی","aansu":"آنسو","deni":"دینی",
 "karni":"کرنی","karne":"کرنے","honi":"ہونی","hone":"ہونے","jani":"جانی",
 "aani":"آنی","kehna":"کہنا","kehta":"کہتا","kehti":"کہتی","kehte":"کہتے",
 "kaha":"کہا","kahi":"کہی","sunaya":"سنایا","dikhaya":"دکھایا",
 "dikhao":"دکھاؤ","bataein":"بتائیں","jayein":"جائیں","aayein":"آئیں",
 "hogaya":"ہو گیا","hogayi":"ہو گئی","hogaye":"ہو گئے","karliya":"کر لیا",
 "karlo":"کر لو","karlein":"کر لیں","lelo":"لے لو","dedo":"دے دو",
 "bhejdo":"بھیج دو","rakhi":"رکھی","rakhe":"رکھے","chala":"چلا","chali":"چلی",
 "chale":"چلے","chalna":"چلنا","rukna":"رکنا","ruka":"رکا","ruki":"رکی",
 "rukay":"رکے","betha":"بیٹھا","bethi":"بیٹھی","khara":"کھڑا","khari":"کھڑی",
 "para":"پڑا","pari":"پڑی","pare":"پڑے","milta":"ملتا","milti":"ملتی",
 "milte":"ملتے","milay":"ملے","milenge":"ملیں گے","milega":"ملے گا",
 "milegi":"ملے گی","aayega":"آئے گا","aayegi":"آئے گی","aayenge":"آئیں گے",
 "jayega":"جائے گا","jayegi":"جائے گی","jayenge":"جائیں گے","karega":"کرے گا",
 "karegi":"کرے گی","karunga":"کروں گا","jaunga":"جاؤں گا","aaunga":"آؤں گا",
 "dunga":"دوں گا","lunga":"لوں گا","kahunga":"کہوں گا","bolunga":"بولوں گا",
 "dekhunga":"دیکھوں گا","sununga":"سنوں گا","bhejunga":"بھیجوں گا",
 "rakhunga":"رکھوں گا","dega":"دے گا","degi":"دے گی","denge":"دیں گے",
 "lega":"لے گا","legi":"لے گی","lenge":"لیں گے","kahega":"کہے گا",
 "bolega":"بولے گا","dekhega":"دیکھے گا","sunega":"سنے گا","bhejega":"بھیجے گا",
 "rakhega":"رکھے گا","khayega":"کھائے گا","piyega":"پیے گا","soyega":"سوئے گا",
 "uthega":"اٹھے گا","baithega":"بیٹھے گا","chalega":"چلے گا","chalegi":"چلے گی","rukega":"رکے گا",
 # adjectives more
 "pyara":"پیارا","pyari":"پیاری","pyare":"پیارے","mazaydar":"مزے دار",
 "mazedar":"مزے دار","dilchasp":"دلچسپ","ajeeb":"عجیب","khaas":"خاص",
 "mashhoor":"مشہور","badnaam":"بدنام","ameer":"امیر","ghareeb":"غریب",
 "gareeb":"غریب","tang":"تنگ","gehra":"گہرا","uncha":"اونچا","neecha":"نیچا",
 "lamba":"لمبا","chhota":"چھوٹا","mota":"موٹا","patla":"پتلا","dubla":"دبلا",
 "taaza":"تازہ","purani":"پرانی","purane":"پرانے","naye":"نئے","acchi":"اچھی",
 "acche":"اچھے","achi":"اچھی","ache":"اچھے","buri":"بری","bure":"برے",
 "sakht":"سخت","naram":"نرم","garam":"گرم","thanda":"ٹھنڈا","thandi":"ٹھنڈی",
 "meetha":"میٹھا","karwa":"کڑوا","khatta":"کھٹا","namkeen":"نمکین",
 # sheher / soobay
 "peshawar":"پشاور","quetta":"کوئٹہ","multan":"ملتان",
 "faisalabad":"فیصل آباد","rawalpindi":"راولپنڈی","gujranwala":"گوجرانوالہ",
 "sialkot":"سیالکوٹ","hyderabad":"حیدرآباد","sukkur":"سکھر","mardan":"مردان",
 "abbottabad":"ایبٹ آباد","murree":"مری","swat":"سوات","gilgit":"گلگت",
 "skardu":"سکردو","punjab":"پنجاب","sindh":"سندھ","balochistan":"بلوچستان",
 "kashmir":"کشمیر",
 # tech / ghar ki cheezein more
 "sim":"سم","package":"پیکج","balance":"بیلنس","recharge":"ریچارج",
 "signal":"سگنل","tower":"ٹاور","generator":"جنریٹر","ups":"یو پی ایس",
 "inverter":"انورٹر","solar":"سولر","panel":"پینل","pankha":"پنکھا",
 "check":"چیک","report":"رپورٹ","list":"لسٹ","page":"پیج","gallery":"گیلری",
 "folder":"فولڈر","drive":"ڈرائیو","restore":"ریسٹور","restart":"ری اسٹارٹ",
 "start":"اسٹارٹ","stop":"اسٹاپ","play":"پلے","pause":"پاز","volume":"والیوم",
 "brightness":"برائٹنس","silent":"سائلنٹ","vibrate":"وائبریٹ","alarm":"الارم",
 "reminder":"ریمائنڈر","timer":"ٹائمر","fridge":"فریج","tv":"ٹی وی","remote":"ریموٹ","antenna":"اینٹینا","dish":"ڈش",
})
ROMAN.update({"kg":"کلوگرام","km":"کلومیٹر","cm":"سینٹی میٹر","mm":"ملی میٹر",
              "mg":"ملی گرام","ml":"ملی لیٹر","gb":"گیگا بائٹ","mb":"میگا بائٹ",
              "kb":"کلو بائٹ","tb":"ٹیرا بائٹ","mph":"میل فی گھنٹہ"})
ROMAN["second"] = "دوسرا"  # ordinal; unit sense handled below
ROMAN.update({"plus": "جمع", "minus": "منفی", "equals": "برابر",
              "equal": "برابر", "ratio": "نسبت"})
_ROMAN_RE = re.compile(r"[A-Za-z]+|\d+")
def _roman_to_urdu(text):
    if not _ASCII_LETTER_RE.search(text):
        return text  # pure Urdu/digits: nothing to convert
    # "second" is ambiguous: after a number it is the unit سیکنڈ
    # ("5 second"), otherwise the ordinal دوسرا ("second chance").
    prev = [""]
    def repl(m):
        word = m.group(0).lower()
        out = "سیکنڈ" if word in ("second", "seconds") and (
            prev[0].isdigit() or prev[0] in
            {"ek","do","teen","chaar","paanch","chhe","saat","aath","nau","das"}) \
            else ROMAN.get(word, m.group(0))
        prev[0] = word
        return out
    return _ROMAN_RE.sub(repl, text)
# Urdu number words 0-99 (irregular forms), then سو/ہزار/لاکھ/کروڑ scales.
# Fix 2026-12-22: numbers were spelled digit-by-digit ("10" -> "ایکصفر");
# now whole numbers convert properly ("10" -> "دس").
NUM_0_99 = [
 "صفر","ایک","دو","تین","چار","پانچ","چھ","سات","آٹھ","نو",
 "دس","گیارہ","بارہ","تیرہ","چودہ","پندرہ","سولہ","سترہ","اٹھارہ","انیس",
 "بیس","اکیس","بائیس","تئیس","چوبیس","پچیس","چھبیس","ستائیس","اٹھائیس","انتیس",
 "تیس","اکتیس","بتیس","تینتیس","چونتیس","پینتیس","چھتیس","سینتیس","اڑتیس","انتالیس",
 "چالیس","اکتالیس","بیالیس","تینتالیس","چوالیس","پینتالیس","چھیالیس","سینتالیس","اڑتالیس","انچاس",
 "پچاس","اکاون","باون","ترپن","چون","پچپن","چھپن","ستاون","اٹھاون","انسٹھ",
 "ساٹھ","اکسٹھ","باسٹھ","تریسٹھ","چونسٹھ","پینسٹھ","چھیاسٹھ","سڑسٹھ","اڑسٹھ","انہتر",
 "ستر","اکہتر","بہتر","تہتر","چوہتر","پچھتر","چھہتر","ستتر","اٹھتر","اناسی",
 "اسی","اکاسی","بیاسی","تراسی","چوراسی","پچاسی","چھیاسی","ستاسی","اٹھاسی","نواسی",
 "نوے","اکانوے","بانوے","ترانوے","چورانوے","پچانوے","چھیانوے","ستانوے","اٹھانوے","ننانوے",
]
def _digits_words(s):
    """Spell a digit string digit-by-digit (fallback for huge numbers)."""
    return " ".join(NUM_0_99[int(d)] for d in s if d.isdecimal())
def _num_words(n):
    # Fuzz fix 2026-12-22: n >= 1 arab (10^9) crashed with IndexError
    # (crore quotient > 99). ارب/کھرب scales added, quotient recurses,
    # and absurd magnitudes fall back to digit spelling instead of crashing.
    if n >= 10**15:
        return _digits_words(str(n))
    if n < 100:
        return NUM_0_99[n]
    parts = []
    for scale, word in ((10**12, "کھرب"), (10**9, "ارب"), (10_000_000, "کروڑ"),
                        (100_000, "لاکھ"), (1_000, "ہزار"), (100, "سو")):
        if n >= scale:
            q, n = divmod(n, scale)
            parts.append((_num_words(q) + " " if q > 1 or scale == 100 else "") + word)
    if n:
        parts.append(NUM_0_99[n])
    return " ".join(parts)
# Urdu ordinals: irregular 1-10 (پہلا/دوسرا/تیسرا/چوتھا/چھٹا/نواں), 100 سوواں;
# otherwise cardinal + واں on the last word (اکیسواں، پچاسواں، ہزارواں).
_ORDINALS = {1:"پہلا",2:"دوسرا",3:"تیسرا",4:"چوتھا",5:"پانچواں",6:"چھٹا",
             7:"ساتواں",8:"آٹھواں",9:"نواں",10:"دسواں",100:"سوواں"}
def _ordinal_words(n):
    if n in _ORDINALS:
        return _ORDINALS[n]
    words = _num_words(n).split()
    words[-1] += "واں"
    return " ".join(words)
_URDU_DIGIT = str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")
def _decimal_words(s):
    parts = s.replace(",", "").split(".")
    whole = parts[0].lstrip("0") or "0"
    # Fuzz fix: >15 digits (incl. Python's 4300-digit int() limit) must not
    # crash int(); spell digit-by-digit instead.
    out = _digits_words(whole) if len(whole) > 15 else _num_words(int(whole))
    for frac in parts[1:]:  # also version numbers: 2.1.5
        out += " اعشاریہ " + _digits_words(frac)
    return out
_SPELL_NUM_RE = re.compile(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)+|\d+")
def _spell_numbers(text):
    # grouped (1,250) and decimal (2.5 / version 2.1.5) numbers included;
    # plain integers as before. Urdu digits already translated by _expressions.
    if not _DIGIT_RE.search(text):
        return text
    return _SPELL_NUM_RE.sub(lambda m: _decimal_words(m.group(0)), text)
# --- Rs / $ / % / date / time expressions (added 2026-12-22) ---
# Runs before TECH/Roman conversion (month names, AM/PM, Rs are Latin) and
# before _spell_numbers; outputs Urdu words only, so nothing is re-spelled.
_MONTHS = {m: w for names, w in [
 (("january","jan","janwari"),"جنوری"), (("february","feb","farwari"),"فروری"),
 (("march","mar"),"مارچ"), (("april","apr"),"اپریل"), (("may","mai"),"مئی"),
 (("june","jun"),"جون"), (("july","jul"),"جولائی"), (("august","aug"),"اگست"),
 (("september","sep","sept"),"ستمبر"), (("october","oct"),"اکتوبر"),
 (("november","nov"),"نومبر"), (("december","dec","disambar"),"دسمبر"),
] for m in names}
_AMT = r"\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?"
def _money(amount, unit, subunit):
    whole, _, frac = amount.replace(",", "").partition(".")
    if len(whole.lstrip("0")) > 15:  # huge amount: digit spelling, no crash
        out = _digits_words(whole) + " " + unit[1]
        cents = int((frac + "00")[:2]) if frac else 0
        return out + (" " + _num_words(cents) + " " + subunit if cents else "")
    n = int(whole)
    out = _num_words(n) + " " + (unit[0] if n == 1 else unit[1])
    cents = int((frac + "00")[:2]) if frac else 0
    if cents:
        out += " " + _num_words(cents) + " " + subunit
    return out
def _date_words(day, month, year=None):
    out = _num_words(day) + " " + _MONTHS[month.lower().rstrip(".")]
    if year:
        out += " " + _num_words(year)
    return out
def _time_words(hour, minute, meridiem=None):
    if meridiem:
        period = "صبح" if meridiem.lower().startswith("a") else ("دوپہر" if hour == 12 else "شام" if hour < 7 else "رات")
        h12 = hour % 12 or 12
    elif hour == 0:
        period, h12 = "رات", 12
    elif hour < 12:
        period, h12 = "صبح", hour
    elif hour == 12:
        period, h12 = "دوپہر", 12
    elif hour < 19:
        period, h12 = "شام", hour - 12
    else:
        period, h12 = "رات", hour - 12
    out = period + " " + _num_words(h12)
    out += " بجے" if minute == 0 else " بج کر " + _num_words(minute) + " منٹ"
    return out
# --- abbreviations + URL/email/phone spoken forms (added 2026-12-22) ---
_LETTER = dict(zip("abcdefghijklmnopqrstuvwxyz",
 "اے بی سی ڈی ای ایف جی ایچ آئی جے کے ایل ایم این او پی کیو آر ایس ٹی یو وی ڈبلیو ایکس وائی زیڈ".split()))
_SPOKEN_WORDS = {"com":"کام","net":"نیٹ","org":"آرگ","gmail":"جی میل","www":"ڈبلیو ڈبلیو ڈبلیو","pk":"پی کے","io":"آئی او","ai":"اے آئی"}
def _spoken_token(tok):
    low = tok.lower()
    if low in _SPOKEN_WORDS: return _SPOKEN_WORDS[low]
    if low in ROMAN: return ROMAN[low]
    if tok in TECH: return TECH[tok]
    out = []
    for ch in tok:
        if ch.lower() in _LETTER: out.append(_LETTER[ch.lower()])
        elif ch.isdecimal(): out.append(NUM_0_99[int(ch)])
    return " ".join(out)
def _spoken_address(s):
    s = re.sub(r"^https?://", "", s, flags=re.I).rstrip(".,!?؛؟")
    s = s.replace("@", " ایٹ ").replace(".", " ڈاٹ ").replace("/", " سلیش ")
    s = s.replace("-", " ڈیش ").replace("_", " انڈر اسکور ").replace("+", " پلس ")
    return " ".join(_spoken_token(t) if t.isascii() and t.isalnum() else t
                    for t in s.split())
_ABBREV = [(re.compile(p), w) for p, w in [
           (r"\bDr\.?(?![A-Za-z])", "ڈاکٹر"), (r"\bMr\.?(?![A-Za-z])", "مسٹر"),
           (r"\bMrs\.?(?![A-Za-z])", "مسز"), (r"\bMs\.?(?![A-Za-z])", "مس"),
           (r"\bProf\.?(?![A-Za-z])", "پروفیسر"), (r"(?i)\betc\.?(?![A-Za-z])", "وغیرہ"),
           (r"(?i)\bvs\.?(?![A-Za-z])", "بمقابلہ"), (r"(?i)\be\.g\.?(?![A-Za-z])", "مثال کے طور پر"),
           (r"(?i)\bi\.e\.?(?![A-Za-z])", "یعنی"), (r"(?i)\bapprox\.?(?![A-Za-z])", "تقریباً"),
           (r"(?i)\bgovt\.?(?![A-Za-z])", "حکومت"), (r"(?i)\bdept\.?(?![A-Za-z])", "شعبہ")]]
_EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
_URL_RE = re.compile(r"(?i)\b(?:https?://|www\.)[^\s]+")
_PHONE_RE = re.compile(r"\+92[\s-]?3\d{2}[\s-]?\d{7}\b|\b03\d{2}[\s-]?\d{7}\b")
def _spoken(text):
    # email first (contains @ and dots), then URL, then phone, then abbrev.
    # Guards are literal substring scans (C speed); a stage whose trigger
    # characters are absent cannot match, so skipping it changes nothing.
    if "@" in text:
        text = _EMAIL_RE.sub(lambda m: _spoken_address(m.group(0)), text)
    low = text.lower()
    if "://" in text or "www." in low:
        text = _URL_RE.sub(lambda m: _spoken_address(m.group(0)), text)
    if "03" in text or "+92" in text:
        def phone(m):
            s = m.group(0)
            return ("پلس " if s.startswith("+") else "") + " ".join(
                NUM_0_99[int(d)] for d in s if d.isdigit())
        text = _PHONE_RE.sub(phone, text)
    if any(s in text for s in ("Dr", "Mr", "Ms", "Prof")) or \
            any(s in low for s in ("etc", "vs", "e.g", "i.e", "approx", "govt", "dept")):
        for pat, word in _ABBREV:
            text = pat.sub(word, text)
    return text
# --- fractions + measurements (added 2026-12-22) ---
# Fractions: 1/2 آدھا, 1/4 ایک چوتھائی, 3/4 تین چوتھائی, 1/3 ایک تہائی,
# generic 5/8 پانچ بٹا آٹھ. Mixed numbers use everyday Pakistani forms:
# 1 1/2 ڈیڑھ, 2 1/2 ڈھائی, 3 1/2 ساڑھے تین, 1 1/4 سوا ایک, 1 3/4 پونے دو.
# Date guard: a slash pair only counts as a fraction when numerator <
# denominator or denominator <= 10, and never next to another slash, so
# 22/12/2026 and 22/12 stay dates. Unicode ½/¼/¾/⅓/⅔ also handled.
_FRACTION_SPECIAL = {(1,2):"آدھا",(1,4):"ایک چوتھائی",(3,4):"تین چوتھائی",
                     (1,3):"ایک تہائی",(2,3):"دو تہائی"}
_UNICODE_FRACTIONS = {"½":"1/2","¼":"1/4","¾":"3/4","⅓":"1/3","⅔":"2/3",
                      "⅕":"1/5","⅖":"2/5","⅗":"3/5","⅘":"4/5","⅛":"1/8"}
def _fraction_words(num, den):
    if (num, den) in _FRACTION_SPECIAL:
        return _FRACTION_SPECIAL[(num, den)]
    return _num_words(num) + " بٹا " + _num_words(den)
def _mixed_words(whole, num, den):
    if (num, den) == (1, 2):
        if whole == 1: return "ڈیڑھ"
        if whole == 2: return "ڈھائی"
        return "ساڑھے " + _num_words(whole)
    if (num, den) == (1, 4):
        return "سوا " + _num_words(whole)
    if (num, den) == (3, 4):
        return "پونے " + _num_words(whole + 1)
    return _num_words(whole) + " " + _fraction_words(num, den)
_MIXED_FRAC_RE = re.compile(r"(?<![\d/])(\d+)\s+(\d+)\s*/\s*(\d+)(?![\d/])")
_SIMPLE_FRAC_RE = re.compile(r"(?<![\d/])(\d+)\s*/\s*(\d+)(?![\d/])")
_UNICODE_FRAC_RES = [(ch, frac, re.compile(rf"(\d+)\s*{ch}"))
                     for ch, frac in _UNICODE_FRACTIONS.items()]
def _fractions(text):
    if "/" not in text and not any(ch in text for ch in _UNICODE_FRACTIONS):
        return text
    for ch, frac, pat in _UNICODE_FRAC_RES:
        if ch in text:
            text = pat.sub(rf"\1 {frac}", text)
            text = text.replace(ch, frac)
    def mixed(m):
        if max(len(g) for g in m.groups()) > 15:
            return m.group(0)  # huge: leave for digit spelling, never crash
        whole, num, den = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return _mixed_words(whole, num, den) if den and num < den else m.group(0)
    text = _MIXED_FRAC_RE.sub(mixed, text)
    def simple(m):
        if max(len(g) for g in m.groups()) > 15:
            return m.group(0)
        num, den = int(m.group(1)), int(m.group(2))
        if not den or not (num < den or den <= 10):
            return m.group(0)  # likely a date shorthand, leave for date stage
        return _fraction_words(num, den)
    return _SIMPLE_FRAC_RE.sub(simple, text)
# Measurements: number + unit, attached or spaced (5kg / 10 km / 2.5 kg).
# Temperature keeps its sign: -5°C منفی پانچ ڈگری سینٹی گریڈ.
_UNITS = [("km/h","کلومیٹر فی گھنٹہ"), ("mph","میل فی گھنٹہ"),
          ("kg","کلوگرام"), ("mg","ملی گرام"), ("km","کلومیٹر"),
          ("cm","سینٹی میٹر"), ("mm","ملی میٹر"), ("ml","ملی لیٹر"),
          ("gb","گیگا بائٹ"), ("mb","میگا بائٹ"), ("kb","کلو بائٹ"),
          ("tb","ٹیرا بائٹ"), ("g","گرام"), ("m","میٹر"), ("l","لیٹر"),
          ("inch","انچ"), ("inches","انچ"), ("ft","فٹ"), ("feet","فٹ")]
_UNIT_WORDS = dict(_UNITS)
_UNITS_ALT = "|".join(re.escape(u) for u, _ in _UNITS)
_TEMP_RE = re.compile(r"(?<![\dA-Za-z])(-)?(\d+(?:\.\d+)?)\s*°\s*([CF])\b", re.I)
_MEASURE_RE = re.compile(
    rf"\b(\d{{1,3}}(?:,\d{{3}})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*({_UNITS_ALT})\b", re.I)
def _measurements(text):
    if not _DIGIT_RE.search(text):
        return text
    if "°" in text:
        def temp(m):
            sign, amount, scale = m.group(1), m.group(2), m.group(3).upper()
            words = _decimal_words(amount)
            if sign:
                words = "منفی " + words
            return words + (" ڈگری سینٹی گریڈ" if scale == "C" else " ڈگری فارن ہائیٹ")
        text = _TEMP_RE.sub(temp, text)
    def measure(m):
        return _decimal_words(m.group(1)) + " " + _UNIT_WORDS[m.group(2).lower()]
    return _MEASURE_RE.sub(measure, text)
# --- ranges / ratios / math symbols (added 2026-12-22) ---
# Ranges: 5-10 / 9-5 / 5–10 -> پانچ سے دس, with currency/percent/unit/
# temperature suffixes (Rs 500-1000, 10-20%, 5-10 kg, 30-35°C) and month/
# ordinal/time ranges (22-25 Dec, 1st-3rd, 9:00-5:00). A hyphen with no
# spaces (or an en/em dash) is a range; a spaced hyphen is minus, so
# "5 - 3 = 2" stays subtraction while "5-10 din" is a range. Equations
# (5-3=2) are math even without spaces. ISO/DMY dates are guarded.
# Ratios: 3:2 / 16:9 / 2:3:4 -> تین نسبت دو; a two-part colon form with a
# two-digit second part (10:30) stays a time unless "ratio" is explicit
# or the colon is spaced (3 : 2). Math: + جمع, - منفی, × ضرب, ÷ تقسیم,
# = برابر, ± جمع منفی, ∓ منفی جمع, unary -5 منفی پانچ, +5 مثبت پانچ,
# comparisons restructured (5 < 10 -> پانچ دس سے چھوٹا ہے).
_NUM = r"(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)"
# Precompiled once (speed pass 2026-12-22): building the month/unit
# alternations and recompiling ~20 patterns on every call was the
# frontend's biggest cost. Guards below are literal substring scans;
# a stage whose trigger characters are absent cannot match.
_MONTHS_ALT = "|".join(sorted(_MONTHS, key=len, reverse=True))
_MONTH_RANGE1_RE = re.compile(
    rf"(?i)\b(\d{{1,2}})\s*[-–—]\s*(\d{{1,2}})\s+({_MONTHS_ALT})\.?(?:\s+(\d{{4}}))?\b")
_MONTH_RANGE2_RE = re.compile(
    rf"(?i)\b({_MONTHS_ALT})\.?\s+(\d{{1,2}})\s*[-–—]\s*(\d{{1,2}})(?:,?\s+(\d{{4}}))?\b")
_ORD_RANGE_RE = re.compile(r"\b(\d+)(?:st|nd|rd|th)\s*[-–—]\s*(\d+)(?:st|nd|rd|th)\b", re.I)
_TIME_RANGE_RE = re.compile(r"\b(\d{1,2}):(\d{2})(?:\s*([AaPp]\.?[Mm]\.?))?\s*[-–—]\s*"
                            r"(\d{1,2}):(\d{2})(?:\s*([AaPp]\.?[Mm]\.?))?\b")
_RATIO_EXPLICIT_RE = re.compile(rf"(?i)\b(?:aspect\s+ratio|ratio)\s+({_NUM}(?:\s*:\s*{_NUM})+)")
_RATIO_RE = re.compile(rf"(?<![\d:]){_NUM}(?:\s*:\s*{_NUM}){{1,2}}(?![\d:])(?:\s+(?i:ratio)\b)?")
_COLON_SPLIT_RE = re.compile(r"\s*:\s*")
_SPACED_COLON_RE = re.compile(r"\s:\s|\s: | :")
_RATIO_TAIL_RE = re.compile(r"(?i)\bratio$")
_RATIO_TAIL_SUB_RE = re.compile(r"(?i)\s+ratio$")
_EQUATION_RE = re.compile(rf"(?<![\dA-Za-z])(-)?({_NUM})\s*([+\-−×÷*/])\s*(-)?({_NUM})\s*=\s*(-)?({_NUM})\b")
_RANGE_RE = re.compile(
    rf"(?<![\d/.\-])(?:(?P<prefix>(?i:rs\.?|pkr|usd)|\$|₨)[ ]?)?"
    rf"(?P<s1>-)?(?P<a>{_NUM})(?:[ ]?(?P<u1>{_UNITS_ALT}|%|°[CF])(?![A-Za-z]))?"
    rf"(?P<sep>\s*[-–—−]\s*)(?P<s2>-)?(?P<b>{_NUM})"
    rf"(?:[ ]?(?P<suffix>{_UNITS_ALT}|%|°[CF]|(?i:rs\.?|pkr|rupees?|dollars?))(?![A-Za-z]))?"
    rf"(?![\d/])(?![-/]\d)(?!\s*=)", re.I)
_CMP_RE = re.compile(rf"(?<![\dA-Za-z])(-)?({_NUM})\s*(≤|≥|≠|<|>)\s*(-)?({_NUM})\b")
_BINARY_RE = re.compile(rf"(?<![\dA-Za-z])(-)?({_NUM})\s*([+×÷*])\s*(-)?({_NUM})\b")
_BINARY_MINUS_RE = re.compile(rf"(?<![\dA-Za-z])(-)?({_NUM})\s+([-−])\s+(-)?({_NUM})\b")
_PLUSMINUS_RE = re.compile(rf"±\s*(-)?({_NUM})")
_MINUSPLUS_RE = re.compile(rf"∓\s*(-)?({_NUM})")
_UNARY_MINUS_RE = re.compile(rf"(?<![\dA-Za-z])-\s?({_NUM})(?!\s*°)")
_UNARY_PLUS_RE = re.compile(rf"(?<![\dA-Za-z])\+\s?({_NUM})")
_SPACE_COLLAPSE_RE = re.compile(r"[ \t]+")
_OPS = {"+": "جمع", "-": "منفی", "−": "منفی", "×": "ضرب", "*": "ضرب",
        "÷": "تقسیم", "/": "تقسیم"}
_CMP = {"<": "چھوٹا", ">": "بڑا", "≤": "چھوٹا یا برابر",
        "≥": "بڑا یا برابر", "≠": "برابر نہیں"}
_LEFTOVER_SYMBOLS = (("±", "جمع منفی"), ("∓", "منفی جمع"), ("≠", "برابر نہیں"),
                     ("≤", "چھوٹا یا برابر"), ("≥", "بڑا یا برابر"),
                     ("×", "ضرب"), ("÷", "تقسیم"), ("−", "منفی"),
                     ("=", "برابر"), ("+", "جمع"), ("<", "چھوٹا"), (">", "بڑا"))
def _signed_words(sign, amount):
    return ("منفی " if sign else "") + _decimal_words(amount)
def _ranges_math(text):
    has_digit = bool(_DIGIT_RE.search(text))
    has_dash = any(c in text for c in "-–—−")
    has_colon = ":" in text
    if has_dash and has_digit and _ASCII_LETTER_RE.search(text):
        low = text.lower()
        if any(m in low for m in _MONTHS):
            # month date range: 22-25 Dec 2026 / Dec 22-25, 2026
            text = _MONTH_RANGE1_RE.sub(
                lambda m: _num_words(int(m.group(1))) + " سے " +
                _date_words(int(m.group(2)), m.group(3),
                            int(m.group(4)) if m.group(4) else None), text)
            text = _MONTH_RANGE2_RE.sub(
                lambda m: _num_words(int(m.group(2))) + " سے " +
                _date_words(int(m.group(3)), m.group(1),
                            int(m.group(4)) if m.group(4) else None), text)
        if any(s in low for s in ("st", "nd", "rd", "th")):
            # ordinal range: 1st-3rd
            text = _ORD_RANGE_RE.sub(
                lambda m: m.group(0) if max(len(m.group(1)), len(m.group(2))) > 15
                else _ordinal_words(int(m.group(1))) + " سے " +
                _ordinal_words(int(m.group(2))), text)
    if has_colon and has_dash:
        # time range: 9:00-5:00 / 9:00 AM - 5:00 PM
        def time_range(m):
            h1, m1, mer1 = int(m.group(1)), int(m.group(2)), m.group(3)
            h2, m2, mer2 = int(m.group(4)), int(m.group(5)), m.group(6)
            if max(h1, h2) > 23 or max(m1, m2) > 59:
                return m.group(0)
            if mer2 and not mer1 and mer2.lower().startswith("p") and h1 < h2:
                mer1 = "AM"  # 9:00-5:00 PM = morning to evening
            return _time_words(h1, m1, mer1) + " سے " + _time_words(h2, m2, mer2)
        text = _TIME_RANGE_RE.sub(time_range, text)
    if has_colon and has_digit:
        # ratios: explicit "ratio 3:2" first, then generic with time guard
        def ratio_words(parts):
            return " نسبت ".join(_decimal_words(p) for p in parts)
        if "ratio" in text.lower():
            text = _RATIO_EXPLICIT_RE.sub(
                lambda m: ratio_words(_COLON_SPLIT_RE.split(m.group(1))), text)
        def ratio(m):
            parts = _COLON_SPLIT_RE.split(m.group(0))
            spaced = bool(_SPACED_COLON_RE.search(m.group(0)))
            if not spaced and len(parts) == 2 and len(parts[1]) == 2 \
                    and parts[0].isdigit() and int(parts[0]) <= 23 \
                    and int(parts[1]) <= 59:
                return m.group(0)  # a time (10:30), handled later
            if not spaced and len(parts) == 3 and all(len(p) == 2 for p in parts[1:]):
                return m.group(0)  # time with seconds (10:30:45)
            return ratio_words(parts)
        text = _RATIO_RE.sub(
            lambda m: ratio(m) if not _RATIO_TAIL_RE.search(m.group(0))
            else ratio_words(_COLON_SPLIT_RE.split(
                _RATIO_TAIL_SUB_RE.sub("", m.group(0)))), text)
    # equations first so 5-3=2 is subtraction, not a range
    if "=" in text:
        def equation(m):
            return (_signed_words(m.group(1), m.group(2)) + " " + _OPS[m.group(3)] +
                    " " + _signed_words(m.group(4), m.group(5)) + " برابر " +
                    _signed_words(m.group(6), m.group(7)))
        text = _EQUATION_RE.sub(equation, text)
    if has_dash and has_digit:
        # numeric ranges with optional currency prefix / unit suffix
        def range_repl(m):
            sep, s2 = m.group("sep"), m.group("s2")
            if sep.strip() in ("-", "−") and sep[:1].isspace() and sep[-1:].isspace():
                return m.group(0)  # spaced hyphen = minus, handled below
            if s2 and sep.strip() in ("-", "−"):
                return m.group(0)  # 5--3 double negative = math
            suffix = (m.group("suffix") or m.group("u1") or "").lower()
            prefix = (m.group("prefix") or "").lower()
            if suffix in _UNIT_WORDS:
                tail = " " + _UNIT_WORDS[suffix]
            elif suffix == "%":
                tail = " فیصد"
            elif suffix.startswith("°"):
                tail = " ڈگری سینٹی گریڈ" if suffix.endswith("c") else " ڈگری فارن ہائیٹ"
            elif suffix in ("rs", "rs.", "pkr", "rupee", "rupees") or \
                    prefix in ("rs", "rs.", "pkr", "₨"):
                tail = " روپے"
            elif suffix in ("dollar", "dollars") or prefix in ("$", "usd"):
                tail = " ڈالر"
            else:
                tail = ""
            return (_signed_words(m.group("s1"), m.group("a")) + " سے " +
                    _signed_words(s2, m.group("b")) + tail)
        text = _RANGE_RE.sub(range_repl, text)
    if any(c in text for c in "<>≤≥≠"):
        # comparisons, restructured: 5 < 10 -> پانچ دس سے چھوٹا ہے
        text = _CMP_RE.sub(
            lambda m: _signed_words(m.group(1), m.group(2)) + " " +
            _signed_words(m.group(4), m.group(5)) + " سے " +
            _CMP[m.group(3)] + " ہے", text)
    # binary math: 5 + 3, 5 - 3 (spaced minus), 5 × 3, 10 ÷ 2, 5*3
    def binary(m):
        return (_signed_words(m.group(1), m.group(2)) + " " + _OPS[m.group(3)] +
                " " + _signed_words(m.group(4), m.group(5)))
    if any(c in text for c in "+×÷*"):
        text = _BINARY_RE.sub(binary, text)
    if "-" in text or "−" in text:
        text = _BINARY_MINUS_RE.sub(binary, text)
    # plus/minus signs and unary signs
    if "±" in text:
        text = _PLUSMINUS_RE.sub(
            lambda m: "جمع منفی " + _signed_words(m.group(1), m.group(2)), text)
    if "∓" in text:
        text = _MINUSPLUS_RE.sub(
            lambda m: "منفی جمع " + _signed_words(m.group(1), m.group(2)), text)
    if "-" in text:
        text = _UNARY_MINUS_RE.sub(
            lambda m: "منفی " + _decimal_words(m.group(1)), text)
    if "+" in text:
        text = _UNARY_PLUS_RE.sub(
            lambda m: "مثبت " + _decimal_words(m.group(1)), text)
    # leftover standalone math symbols (variables etc.), never <unk>
    for sym, word in _LEFTOVER_SYMBOLS:
        if sym in text:
            text = text.replace(sym, " " + word + " ")
    if "  " in text or "\t" in text:
        text = _SPACE_COLLAPSE_RE.sub(" ", text)
    return text
_MONTH_NAMES = list(dict.fromkeys(_MONTHS.values()))
_HUGE_DIGITS_RE = re.compile(r"\d{21,}(?:(?:st|nd|rd|th)(?![A-Za-z]))?", re.I)
_HUGE_GROUPED_RE = re.compile(r"(?:\d{1,3},){8,}\d{3}")
_RS_CURRENCY_RE = re.compile(
    rf"(?i)\b(?:rs\.?|pkr)\s*({_AMT})|₨\s*({_AMT})|\b({_AMT})\s*(?:rs\.?|pkr|rupees?)\b")
_DOLLAR_CURRENCY_RE = re.compile(
    rf"\$\s*({_AMT})|\b({_AMT})\s*\$|\bUSD\s*({_AMT})|\b({_AMT})\s*dollars?\b", re.I)
_PERCENT_RE = re.compile(r"(\d+(?:\.\d+)?)\s*[%٪]")
_ISO_DATE_RE = re.compile(r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b")
_DMY_DATE_RE = re.compile(r"\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b")
_DATE1_RE = re.compile(rf"(?i)\b(\d{{1,2}})(?:st|nd|rd|th)?\s+({_MONTHS_ALT})\.?(?:\s+(\d{{4}}))?\b")
_DATE2_RE = re.compile(rf"(?i)\b({_MONTHS_ALT})\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s+(\d{{4}}))?\b")
_ORDINAL_RE = re.compile(r"\b(\d{1,3}(?:,\d{3})+|\d+)(?:st|nd|rd|th)\b", re.I)
_TIME_RE = re.compile(r"\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AaPp]\.?[Mm]\.?))?\b")
_URDU_DIGIT_RE = re.compile(r"[\u06f0-\u06f9]")
def _expressions(text):
    if _URDU_DIGIT_RE.search(text):
        text = text.translate(_URDU_DIGIT)
    text = _spoken(text)
    has_digit = bool(_DIGIT_RE.search(text))
    if has_digit and len(text) >= 21:
        # Fuzz fix: absurd digit runs (IDs, 5000-digit numbers) digit-spell
        # up front; otherwise suffix regexes below backtrack quadratically
        # over them (one fuzz input took 9.2s) and int() can hit its digit
        # limit. (no \b anchor: "999...kg" would backtrack over the run)
        text = _HUGE_DIGITS_RE.sub(
            lambda m: _digits_words(m.group(0)) + " ", text)
        if "," in text:
            text = _HUGE_GROUPED_RE.sub(
                lambda m: _digits_words(m.group(0)) + " ", text)
    text = _ranges_math(text)
    # Guards use one lowercase snapshot: every stage below outputs Urdu
    # words only, so no Latin trigger can appear later that was absent in
    # the snapshot (a consumed trigger just makes a sub no-op).
    low = text.lower() if has_digit else ""
    if has_digit:
        # currency: Rs 500 / Rs. 1,250.50 / PKR 500 / 500 Rs / ₨500
        if "rs" in low or "pkr" in low or "rupee" in low or "₨" in text:
            text = _RS_CURRENCY_RE.sub(
                lambda m: _money(next(g for g in m.groups() if g),
                                 ("روپیہ", "روپے"), "پیسے"), text)
        # currency: $40 / $10.50 / 40$ / USD 40 / 40 dollars
        if "$" in text or "usd" in low or "dollar" in low:
            text = _DOLLAR_CURRENCY_RE.sub(
                lambda m: _money(next(g for g in m.groups() if g),
                                 ("ڈالر", "ڈالر"), "سینٹ"), text)
        # percent: 50% / 2.5% / ۵۰٪
        if "%" in text or "٪" in text:
            text = _PERCENT_RE.sub(
                lambda m: _decimal_words(m.group(1)) + " فیصد", text)
    text = _fractions(text)
    text = _measurements(text)
    if _DIGIT_RE.search(text):
        if "-" in text or "/" in text:
            # date: 2026-12-22
            def iso(m):
                y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
                return _num_words(d) + " " + _MONTH_NAMES[mo-1] + " " + _num_words(y) if 1 <= mo <= 12 and 1 <= d <= 31 else m.group(0)
            text = _ISO_DATE_RE.sub(iso, text)
            # date: 22/12/2026 (Pakistan day-first)
            def dmy(m):
                d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
                return _num_words(d) + " " + _MONTH_NAMES[mo-1] + " " + _num_words(y) if 1 <= mo <= 12 and 1 <= d <= 31 else m.group(0)
            text = _DMY_DATE_RE.sub(dmy, text)
        if _ASCII_LETTER_RE.search(text):
            if not low:
                low = text.lower()
            if any(m in low for m in _MONTHS):
                # date: 22 Dec 2026 / 22nd December / Dec 22, 2026
                text = _DATE1_RE.sub(
                    lambda m: _date_words(int(m.group(1)), m.group(2),
                                          int(m.group(3)) if m.group(3) else None), text)
                text = _DATE2_RE.sub(
                    lambda m: _date_words(int(m.group(2)), m.group(1),
                                          int(m.group(3)) if m.group(3) else None), text)
            if any(s in low for s in ("st", "nd", "rd", "th")):
                # ordinal numbers: 1st / 2nd / 3rd / 21st / 100th
                # (after dates, so "22nd December" stays a date)
                text = _ORDINAL_RE.sub(
                    lambda m: _digits_words(m.group(1).replace(",", ""))
                    if len(m.group(1).replace(",", "")) > 15
                    else _ordinal_words(int(m.group(1).replace(",", ""))), text)
        if ":" in text:
            # time: 10:30 / 10:30 PM / 22:15
            def tim(m):
                h, mi = int(m.group(1)), int(m.group(2))
                return _time_words(h, mi, m.group(3)) if h <= 23 and mi <= 59 else m.group(0)
            text = _TIME_RE.sub(tim, text)
    return text
# --- emoji / markdown / code stripping for TTS (added 2026-12-22) ---
# Assistant replies carry markdown and emoji that must never be read aloud
# character-by-character (and emoji are not in SYMBOLS, so they encoded as
# <unk>). Fenced code blocks are replaced by a short spoken marker instead
# of being spelled out; inline code keeps its content (usually a term or
# command name). Links keep their visible text only, images their alt text.
# Emoji/symbol pictographs (unicodedata category So, skin-tone modifiers,
# variation selectors) are dropped; currency symbols ($, ₨) are category
# Sc and survive for _expressions. Arrows become a comma pause.
_FENCED_RE = re.compile(r"```[^\n]*\n.*?```", re.S)
_FENCED_OPEN_RE = re.compile(r"```[^\n]*\n.*\Z", re.S)
_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\([^)]*\)")
_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]*\)")
_INLINE_CODE_RE = re.compile(r"`([^`]+)`")
_BR_RE = re.compile(r"(?i)<br\s*/?>")
_HTML_TAG_RE = re.compile(r"</?[A-Za-z][^>]*>")
_TABLE_SEP_RE = re.compile(r"(?m)^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$")
_HEADING_RE = re.compile(r"(?m)^\s{0,3}#{1,6}\s+")
_BLOCKQUOTE_RE = re.compile(r"(?m)^\s*>\s?")
_BULLET_RE = re.compile(r"(?m)^\s*[-*+•]\s+")
_HR_RE = re.compile(r"(?m)^\s*(?:-{3,}|\*{3,}|_{3,})\s*$")
_BOLD_STAR_RE = re.compile(r"\*\*([^*]+)\*\*")
_BOLD_UNDER_RE = re.compile(r"__([^_]+)__")
_STRIKE_RE = re.compile(r"~~([^~]+)~~")
_ITALIC_STAR_RE = re.compile(r"(?<!\w)\*([^*\n]+)\*(?!\w)")
_ITALIC_UNDER_RE = re.compile(r"(?<!\w)_([^_\n]+)_(?!\w)")
_ARROW_RE = re.compile(r"\s*(?:->|→|=>|⇒)\s*")
# Detector for the emoji filter below: a superset of every codepoint the
# filter can remove (category So except °, skin tones, VS16, keycap),
# verified exhaustively against unicodedata. Plain Urdu/Latin text never
# matches, so the per-character category loop only runs when needed.
_EMOJI_DETECT_RE = re.compile(
    r"[\u00a6\u00a9\u00ae\u0482\u0580-\u058f\u060e\u060f\u06de\u06e9"
    r"\u06fd\u06fe\u07f6\u0900-\u1fff\u2000-\u200b\u200e-\uffff]"
    r"|[^\x00-\uffff]")
_EMOTICON_RE = re.compile(r"(?:^|\s)(?:[:;=8xX][-o^']?[)D(Pp/\\|]|<3)(?=\s|$)")
_ZWJ_RE = re.compile(r"(?<![\u0600-\u06FF])\u200d|\u200d(?![\u0600-\u06FF])")
_NEWLINE_PAUSE_RE = re.compile(r"(?<=\S)(?<![۔؟?!.؛:])\s*\n+\s*")
_NEWLINE_RE = re.compile(r"\s*\n+\s*")
def _strip_markup(text):
    # Guards check the current text at each stage (earlier stages can
    # expose later triggers, e.g. link text or <br> newlines).
    if "```" in text:
        # fenced code blocks (```lang ... ```), also unterminated at end
        text = _FENCED_RE.sub(" (کوڈ) ", text)
        text = _FENCED_OPEN_RE.sub(" (کوڈ) ", text)
    if "[" in text:
        # images ![alt](url) -> alt, links [text](url) -> text
        text = _IMAGE_RE.sub(r"\1", text)
        text = _LINK_RE.sub(r"\1", text)
    if "`" in text:
        text = _INLINE_CODE_RE.sub(r"\1", text)  # inline code keeps content
    if "<" in text:
        # HTML tags keep inner text; <br> is a line break
        text = _BR_RE.sub("\n", text)
        text = _HTML_TAG_RE.sub("", text)
    if "-" in text:
        # table separator rows |---|---| dropped
        text = _TABLE_SEP_RE.sub("", text)
    if "|" in text:
        text = text.replace("|", " ")
    # headings, blockquotes, list bullets, horizontal rules (line starts)
    if "#" in text:
        text = _HEADING_RE.sub("", text)
    if ">" in text:
        text = _BLOCKQUOTE_RE.sub("", text)
    if any(c in text for c in "-*+•"):
        text = _BULLET_RE.sub("", text)
    if "---" in text or "***" in text or "___" in text:
        text = _HR_RE.sub("", text)
    # bold/italic/strikethrough markers, content kept
    if "**" in text:
        text = _BOLD_STAR_RE.sub(r"\1", text)
    if "__" in text:
        text = _BOLD_UNDER_RE.sub(r"\1", text)
    if "~~" in text:
        text = _STRIKE_RE.sub(r"\1", text)
    if "*" in text:
        text = _ITALIC_STAR_RE.sub(r"\1", text)
    if "_" in text:
        text = _ITALIC_UNDER_RE.sub(r"\1", text)
    if "->" in text or "→" in text or "=>" in text or "⇒" in text:
        text = _ARROW_RE.sub("، ", text)  # arrows read as a pause
    if _EMOJI_DETECT_RE.search(text):
        # emoji / pictographs / dingbats + modifiers + variation selectors
        text = "".join(c for c in text
                       if (unicodedata.category(c) != "So" or c == "°")
                       and not (0x1F3FB <= ord(c) <= 0x1F3FF)  # skin tones
                       and ord(c) not in (0xFE0F, 0x20E3))     # VS16, keycap
    if any(c in text for c in ":;=<8xX"):
        text = _EMOTICON_RE.sub(" ", text)  # emoticons :) ;) :-D <3
    if "\u200d" in text:
        # ZWJ left behind by removed emoji (Urdu-internal ZWJ kept)
        text = _ZWJ_RE.sub("", text)
    if "\n" in text:
        # newlines are not symbols: a paragraph/list break becomes a
        # sentence pause, or a plain space after a terminator
        text = _NEWLINE_PAUSE_RE.sub("۔ ", text)
        text = _NEWLINE_RE.sub(" ", text)
    if "  " in text or "\t" in text:
        text = _SPACE_COLLAPSE_RE.sub(" ", text)
    return text.strip()
# --- final unknown-character cleanup (fuzz fix 2026-12-22) ---
# Anything still outside SYMBOLS would encode as <unk> (1.77% of chars in
# fuzzing: curly quotes, em dashes, control/bidi chars, other scripts,
# standalone $/%/&/#...). Common symbols get spoken/punct equivalents,
# accented Latin decomposes to its base letter (café -> cafe), and the
# rest (control chars, foreign scripts, leftover pictographs) becomes a
# space so words never join. Vocab/IDs unchanged; encode() is now
# <unk>-free by construction.
_SYMBOL_WORDS = {"&": " اور ", "%": " فیصد ", "$": " ڈالر ", "€": " یورو ",
                 "£": " پاؤنڈ ", "₹": " روپے ", "₨": " روپے ", "¥": " ین ",
                 "¢": " سینٹ ", "@": " ایٹ ", "#": " نمبر ", "*": " ستارہ ",
                 "~": " تقریباً ", "°": " ڈگری ", "•": "، ", "·": "، ",
                 "|": "، ", "“": '"', "”": '"', "‘": "'", "’": "'",
                 "′": "'", "″": '"', "–": "-", "—": "-", "―": "-",
                 "[": "(", "]": ")", "{": "(", "}": ")", "_": " "}
def _cleanup_unknown(text):
    # Fast path: typical normalized Urdu is already all-symbols (none of
    # _SYMBOL_WORDS' keys are symbols), so only space collapse remains.
    if set(text) <= _SYM_SET:
        if "  " in text or "\t" in text:
            text = _SPACE_COLLAPSE_RE.sub(" ", text)
        return text.strip()
    for sym, word in _SYMBOL_WORDS.items():
        if sym in text:
            text = text.replace(sym, word)
    out = []
    for ch in text:
        if ch in SYM2ID:
            out.append(ch)
            continue
        kept = [VARIANTS.get(c, c) for c in unicodedata.normalize("NFKD", ch)]
        kept = [c for c in kept if c in SYM2ID]
        out.append("".join(kept) if kept else " ")
    return _SPACE_COLLAPSE_RE.sub(" ", "".join(out)).strip()
_TECH_RES = [(re.compile(rf"\b{k}\b"), k, v) for k, v in TECH.items()]
_HINT_RES = [(re.compile(rf"(?<!\S){k}(?!\S)"), k, v) for k, v in HINTS.items()]
def normalize(text):
    text = unicodedata.normalize("NFC", text)
    text = _strip_markup(text)
    for k in set(text) & VARIANTS.keys():
        text = text.replace(k, VARIANTS[k])
    text = _expressions(text)
    for pat, k, v in _TECH_RES:
        if k in text:
            text = pat.sub(v, text)
    text = _roman_to_urdu(text)
    # Spell numbers before punctuation mapping so grouped commas (1,250)
    # are consumed as numbers, not turned into Urdu commas.
    text = _spell_numbers(text)
    # Latin punctuation (Roman input) -> Urdu equivalents; "?", ";" have no symbol.
    # "." "!" ":" "-" "'" '"' "(" ")" already in PUNCT, kept as-is.
    text = text.replace(",", "،").replace("?", "؟").replace(";", "؛")
    if "/" in text:
        text = text.replace("/", " سلیش ")  # leftover slash is not a symbol
    for pat, k, v in _HINT_RES:
        if k in text:
            text = pat.sub(v, text)
    return _cleanup_unknown(text)
def encode(text):
    return [SYM2ID.get(c,1) for c in normalize(text)]
# --- sentence splitting for TTS chunks (added 2026-12-22) ---
# Long replies must be synthesized in pieces: VITS quality/latency degrade on
# very long inputs. split_chunks() normalizes first (so abbreviations,
# decimals, URLs and phone numbers are already spoken words and their dots
# cannot be mistaken for sentence ends), then packs whole sentences into
# chunks of at most max_chars. A single over-long sentence falls back to
# clause punctuation (، ؛ :), then words, then a hard character cut, so the
# length guarantee always holds. Paragraph breaks force a sentence boundary.
_SENT_END = "۔؟?!.؛;"
_CLOSERS = "\"'”’»)]"
_ABBREV_END = {"dr","mr","mrs","ms","prof","etc","vs","approx","govt","dept","rs","st","no"}
def split_sentences(text):
    sentences = []
    for para in re.split(r"\n+", text):
        para = re.sub(r"\s+", " ", para).strip()
        start, i, n = 0, 0, len(para)
        while i < n:
            ch = para[i]
            end = None
            if ch == "." and para[i:i+3] == "...":
                end = i + 3  # ellipsis is one terminator
            elif ch == "…":
                end = i + 1
            elif ch in _SENT_END:
                if ch == ".":
                    # word before the dot, scanned backwards (slicing
                    # para[:i] + regex here was O(n^2) on long paragraphs)
                    j = i - 1
                    while j >= 0 and para[j].isascii() and para[j].isalpha():
                        j -= 1
                    prev = para[j+1:i]
                    if prev and (len(prev) == 1
                                 or prev.lower() in _ABBREV_END):
                        i += 1
                        continue  # initial / abbreviation, not a sentence end
                    if 0 < i < n - 1 and para[i-1].isdigit() and para[i+1].isdigit():
                        i += 1
                        continue  # decimal point
                end = i + 1
                while end < n and para[end] in "؟?!":  # "?!" / "!!" combos
                    end += 1
            if end is None:
                i += 1
                continue
            while end < n and para[end] in _CLOSERS:
                end += 1
            # Urdu terminators may butt against the next sentence with no
            # space; ASCII ones need space/end so domains stay intact.
            if ch in "۔؟؛" or end >= n or para[end] == " ":
                sentences.append(para[start:end].strip())
                start = i = end
                while start < n and para[start] == " ":
                    start += 1
                i = start
            else:
                i = end
        if para[start:].strip():
            sentences.append(para[start:].strip())
    return [s for s in sentences if s]
def _hard_split(unit, max_chars):
    """Split one over-long unit at clauses, then words, then characters."""
    if len(unit) <= max_chars:
        return [unit]
    clauses = [c.strip() for c in re.split(r"(?<=[،,؛;:])\s+", unit) if c.strip()]
    pieces = []
    for clause in clauses:
        if len(clause) <= max_chars:
            pieces.append(clause)
            continue
        for word in clause.split():
            if len(word) <= max_chars:
                pieces.append(word)
            else:  # pathological single token: guarantee the cap
                pieces.extend(word[j:j+max_chars]
                              for j in range(0, len(word), max_chars))
    return pieces
def split_chunks(text, max_chars=180):
    if max_chars < 1:
        raise ValueError("max_chars must be at least 1")
    units = []
    for sentence in split_sentences(normalize(text)):
        units.extend(_hard_split(sentence, max_chars))
    chunks, current = [], ""
    for unit in units:
        if not current:
            current = unit
        elif len(current) + 1 + len(unit) <= max_chars:
            current += " " + unit
        else:
            chunks.append(current)
            current = unit
    if current:
        chunks.append(current)
    return chunks
