"use strict";
/*
 * Urdu character frontend — JavaScript port of urdu_frontend.py
 * (web / Android use). Same behavior, same 146-symbol vocab and symbol
 * IDs; parity with the Python original is verified by parity_check.py
 * (normalize / encode / splitSentences / splitChunks over the fuzz
 * corpus + systematic cases). Own code, no phonemizer/eSpeak.
 *
 * Port notes:
 * - Python regex semantics are reproduced by rx(): Unicode \b, \w, \s,
 *   \d, bare (?i)/(?m), (?P<name>), \Z and Python's $ are translated
 *   to JS equivalents, so pattern strings below match the Python ones.
 * - Non-ASCII decimal digits (Urdu, Devanagari, ...) are converted to
 *   ASCII up front; Python spells every such digit later in the
 *   pipeline, so the result is identical.
 * - Dictionaries below were extracted from the Python module, not
 *   retyped. If urdu_frontend.py data changes, re-extract and re-run
 *   the parity check.
 */

// Python str whitespace set (JS \s differs: no \x1c-\x1f/\x85, adds FEFF).
const WS = "\\u0009\\u000a\\u000b\\u000c\\u000d\\u001c-\\u001f\\u0020\\u0085" +
  "\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const WORD = "\\p{L}\\p{N}_"; // Python \w: alphanumeric + underscore

function rx(src, flags) {
  flags = flags || "";
  let addI = false, addM = false;
  src = src.replace(/\(\?i\)/g, () => { addI = true; return ""; });
  src = src.replace(/\(\?m\)/g, () => { addM = true; return ""; });
  src = src.replace(/\(\?i:/g, () => { addI = true; return "(?:"; });
  src = src.replace(/\(\?P</g, "(?<");
  let out = "", inClass = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\" && i + 1 < src.length) {
      const n = src[i + 1];
      if (n === "d") out += inClass ? "\\p{Nd}" : "[\\p{Nd}]";
      else if (n === "w") out += inClass ? WORD : "[" + WORD + "]";
      else if (n === "s") out += inClass ? WS : "[" + WS + "]";
      else if (n === "S") out += "[^" + WS + "]";
      else if (n === "b" && !inClass) {
        out += "(?:(?<![" + WORD + "])(?=[" + WORD + "])" +
               "|(?<=[" + WORD + "])(?![" + WORD + "]))";
      } else if (n === "Z") out += "(?![\\s\\S])";
      else if (n === "x") { out += "\\u00" + src.substr(i + 2, 2); i += 2; }
      else out += "\\" + n;
      i++;
    } else if (c === "[") { inClass = true; out += c; }
    else if (c === "]") { inClass = false; out += c; }
    else if (c === "^" && addM && !inClass && out === "") {
      out += "(?:^|(?<=\\n))"; // Python (?m)^: start or after \n only
    } else if (c === "$" && !inClass) {
      out += addM ? "(?=\\n|(?![\\s\\S]))" : "(?=\\n?(?![\\s\\S]))";
    } else out += c;
  }
  let f = flags + "u" + (addI ? "i" : "");
  f = [...new Set(f)].join("");
  return new RegExp(out, f);
}

// re.sub equivalent: repl is a literal string or fn(m) with m[0], m[1]..,
// m.groups for named groups (undefined where Python gives None).
function sub(re, repl, text) {
  if (typeof repl === "string") return text.replace(re, repl);
  return text.replace(re, (...args) => {
    let groups = {}, gs = args.slice(1, -2);
    if (typeof args[args.length - 1] === "object") {
      groups = args[args.length - 1];
      gs = args.slice(1, -3);
    }
    const m = [args[0], ...gs];
    m.groups = groups;
    return repl(m);
  });
}
function search(re, text) { re.lastIndex = 0; return re.test(text); }
function rep(text, a, b) { return text.split(a).join(b); } // str.replace all
const STRIP_RE = new RegExp("^(?:[" + WS + "]+)|(?:[" + WS + "]+)$", "gu");
function pyStrip(s) { return s.replace(STRIP_RE, ""); }
const WS_SPLIT_RE = new RegExp("[" + WS + "]+", "u");
const WS_START_RE = new RegExp("^[" + WS + "]", "u");
const WS_END_RE = new RegExp("[" + WS + "]$", "u");
function pySplit(s) { return s.split(WS_SPLIT_RE).filter(Boolean); }
function cpLen(s) { return [...s].length; } // Python len(): code points
const ND_RE = /\p{Nd}/u;
const DIGIT_RE = /[\p{Nd}\p{No}]/u; // Python str.isdigit (approx.)
function digitValue(c) {
  const cp = c.codePointAt(0);
  if (cp >= 48 && cp <= 57) return cp - 48;
  for (const s of ND_STARTS) if (cp >= s && cp <= s + 9) return cp - s;
  return 0;
}
function convertNdDigits(text) {
  if (!ND_RE.test(text)) return text;
  return [...text].map(c => ND_RE.test(c) ? String(digitValue(c)) : c).join("");
}

const SYMBOLS = ["<pad>", "<unk>", "ا", "آ", "ب", "پ", "ت", "ٹ", "ث", "ج", "چ", "ح", "خ", "د", "ڈ", "ذ", "ر", "ڑ", "ز", "ژ", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ک", "گ", "ل", "م", "ن", "و", "ہ", "ھ", "ے", "ی", "ے", "ؤ", "ئ", "ء", "ً", "ٌ", "ٍ", "َ", "ُ", "ِ", "ّ", "ْ", "ٰ", "ٓ", "ٔ", "۔", "،", "؟", "!", "؛", ":", "«", "»", "(", ")", "\"", "'", "-", ".", "…", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹", " ", "‌", "‍", "ں"];
const VARIANTS = [["ك", "ک"], ["ڪ", "ک"], ["ي", "ی"], ["ه", "ہ"], ["ة", "ہ"], ["ۃ", "ہ"], ["ۀ", "ہ"], ["ۂ", "ہ"], ["ە", "ہ"], ["ى", "ی"], ["ٱ", "ا"], ["ٲ", "ا"], ["ٳ", "ا"], ["أ", "ا"], ["إ", "ا"], ["ۓ", "ے"]];
const TECH = [["APK", "اے پی کے"], ["Mac", "میک"], ["AI", "اے آئی"], ["backup", "بیک اپ"], ["settings", "سیٹنگز"], ["Android", "اینڈرائیڈ"], ["USB", "یو ایس بی"]];
const HINTS = [["علم", "عِلْم"], ["عمل", "عَمَل"], ["ملک", "مُلْک"]];
const ROMAN = [["assalam", "السلام"], ["alaikum", "علیکم"], ["salam", "سلام"], ["shukriya", "شکریہ"], ["mehrbani", "مہربانی"], ["khuda", "خدا"], ["hafiz", "حافظ"], ["allah", "اللہ"], ["inshallah", "ان شاء اللہ"], ["mashallah", "ماشاء اللہ"], ["alhamdulillah", "الحمدللہ"], ["pakistan", "پاکستان"], ["islamabad", "اسلام آباد"], ["karachi", "کراچی"], ["lahore", "لاہور"], ["ahmad", "احمد"], ["drelvox", "ڈریلووکس"], ["darul", "دار"], ["hukumat", "حکومت"], ["urdu", "اردو"], ["test", "ٹیسٹ"], ["main", "میں"], ["mein", "میں"], ["ma", "میں"], ["hum", "ہم"], ["tum", "تم"], ["aap", "آپ"], ["ap", "آپ"], ["mera", "میرا"], ["meri", "میری"], ["mere", "میرے"], ["tera", "تیرا"], ["hamara", "ہمارا"], ["apka", "آپ کا"], ["aapka", "آپ کا"], ["apki", "آپ کی"], ["aapki", "آپ کی"], ["mujhe", "مجھے"], ["mujh", "مجھ"], ["tujhe", "تجھے"], ["humein", "ہمیں"], ["aapko", "آپ کو"], ["apko", "آپ کو"], ["unko", "ان کو"], ["inko", "ان کو"], ["isko", "اس کو"], ["usko", "اس کو"], ["koi", "کوئی"], ["kuch", "کچھ"], ["sab", "سب"], ["har", "ہر"], ["kisi", "کسی"], ["sabhi", "سبھی"], ["ye", "یہ"], ["yeh", "یہ"], ["wo", "وہ"], ["woh", "وہ"], ["is", "اس"], ["us", "اس"], ["in", "ان"], ["un", "ان"], ["jo", "جو"], ["jab", "جب"], ["tab", "تب"], ["aur", "اور"], ["ur", "اور"], ["lekin", "لیکن"], ["magar", "مگر"], ["kyunki", "کیونکہ"], ["agar", "اگر"], ["to", "تو"], ["bhi", "بھی"], ["hi", "ہی"], ["na", "نہ"], ["nahi", "نہیں"], ["nahin", "نہیں"], ["mat", "مت"], ["sirf", "صرف"], ["bas", "بس"], ["phir", "پھر"], ["ab", "اب"], ["abhi", "ابھی"], ["aaj", "آج"], ["kal", "کل"], ["parso", "پرسوں"], ["pehle", "پہلے"], ["baad", "بعد"], ["saath", "ساتھ"], ["liye", "لیے"], ["lye", "لیے"], ["wala", "والا"], ["wali", "والی"], ["walay", "والے"], ["ka", "کا"], ["ki", "کی"], ["ke", "کے"], ["ko", "کو"], ["se", "سے"], ["sa", "سے"], ["par", "پر"], ["tak", "تک"], ["ne", "نے"], ["kya", "کیا"], ["kia", "کیا"], ["kab", "کب"], ["kahan", "کہاں"], ["kyun", "کیوں"], ["kaise", "کیسے"], ["kitna", "کتنا"], ["kitni", "کتنی"], ["kaun", "کون"], ["kis", "کس"], ["hai", "ہے"], ["ha", "ہے"], ["hain", "ہیں"], ["hn", "ہیں"], ["hoon", "ہوں"], ["ho", "ہو"], ["tha", "تھا"], ["thi", "تھی"], ["thay", "تھے"], ["ga", "گا"], ["gi", "گی"], ["gay", "گے"], ["hoga", "ہوگا"], ["hogi", "ہوگی"], ["honge", "ہوں گے"], ["hona", "ہونا"], ["hota", "ہوتا"], ["hoti", "ہوتی"], ["hote", "ہوتے"], ["raha", "رہا"], ["rahi", "رہی"], ["rahe", "رہے"], ["chahiye", "چاہیے"], ["chahye", "چاہیے"], ["sakta", "سکتا"], ["sakti", "سکتی"], ["sakte", "سکتے"], ["karo", "کرو"], ["kro", "کرو"], ["karna", "کرنا"], ["kiya", "کیا"], ["kar", "کر"], ["kr", "کر"], ["karte", "کرتے"], ["karta", "کرتا"], ["karti", "کرتی"], ["karenge", "کریں گے"], ["jao", "جاؤ"], ["jana", "جانا"], ["gaya", "گیا"], ["gayi", "گئی"], ["aao", "آؤ"], ["aana", "آنا"], ["aaya", "آیا"], ["aayi", "آئی"], ["dekho", "دیکھو"], ["dekha", "دیکھا"], ["suno", "سنو"], ["bolo", "بولو"], ["batao", "بتاؤ"], ["bataya", "بتایا"], ["samjho", "سمجھو"], ["samajh", "سمجھ"], ["chalo", "چلو"], ["ruko", "رکو"], ["kholo", "کھولو"], ["band", "بند"], ["shuru", "شروع"], ["khatam", "ختم"], ["milna", "ملنا"], ["mila", "ملا"], ["mili", "ملی"], ["mile", "ملے"], ["lena", "لینا"], ["liya", "لیا"], ["dena", "دینا"], ["diya", "دیا"], ["bhejo", "بھیجو"], ["bheja", "بھیجا"], ["rakho", "رکھو"], ["rakha", "رکھا"], ["kaam", "کام"], ["baat", "بات"], ["din", "دن"], ["raat", "رات"], ["subah", "صبح"], ["shaam", "شام"], ["waqt", "وقت"], ["saal", "سال"], ["mahina", "مہینہ"], ["hafta", "ہفتہ"], ["ghanta", "گھنٹہ"], ["minute", "منٹ"], ["paisa", "پیسہ"], ["paise", "پیسے"], ["rupay", "روپے"], ["ghar", "گھر"], ["sheher", "شہر"], ["mulk", "ملک"], ["log", "لوگ"], ["dost", "دوست"], ["bhai", "بھائی"], ["behan", "بہن"], ["ammi", "امی"], ["abbu", "ابو"], ["naam", "نام"], ["number", "نمبر"], ["phone", "فون"], ["mobile", "موبائل"], ["computer", "کمپیوٹر"], ["file", "فائل"], ["files", "فائلیں"], ["app", "ایپ"], ["website", "ویب سائٹ"], ["download", "ڈاؤن لوڈ"], ["install", "انسٹال"], ["update", "اپڈیٹ"], ["version", "ورژن"], ["voice", "آواز"], ["awaz", "آواز"], ["awaaz", "آواز"], ["jawab", "جواب"], ["sawal", "سوال"], ["masla", "مسئلہ"], ["mushkil", "مشکل"], ["asaan", "آسان"], ["aasan", "آسان"], ["theek", "ٹھیک"], ["sahi", "صحیح"], ["galat", "غلط"], ["ghalat", "غلط"], ["acha", "اچھا"], ["achha", "اچھا"], ["accha", "اچھا"], ["bura", "برا"], ["bara", "بڑا"], ["bada", "بڑا"], ["badi", "بڑی"], ["chota", "چھوٹا"], ["naya", "نیا"], ["nayi", "نئی"], ["purana", "پرانا"], ["pehla", "پہلا"], ["doosra", "دوسرا"], ["dusra", "دوسرا"], ["teesra", "تیسرا"], ["bohat", "بہت"], ["boht", "بہت"], ["zyada", "زیادہ"], ["kam", "کم"], ["thoda", "تھوڑا"], ["thora", "تھوڑا"], ["bilkul", "بالکل"], ["zaroor", "ضرور"], ["shayad", "شاید"], ["jaldi", "جلدی"], ["dheere", "دھیرے"], ["ahista", "آہستہ"], ["kabhi", "کبھی"], ["hamesha", "ہمیشہ"], ["aksar", "اکثر"], ["ek", "ایک"], ["do", "دو"], ["teen", "تین"], ["chaar", "چار"], ["paanch", "پانچ"], ["chhe", "چھ"], ["saat", "سات"], ["aath", "آٹھ"], ["nau", "نو"], ["das", "دس"], ["gyarah", "گیارہ"], ["barah", "بارہ"], ["bees", "بیس"], ["tees", "تیس"], ["chalees", "چالیس"], ["pachaas", "پچاس"], ["sau", "سو"], ["hazaar", "ہزار"], ["lakh", "لاکھ"], ["crore", "کروڑ"], ["pehli", "پہلی"], ["doosri", "دوسری"], ["dusri", "دوسری"], ["doosray", "دوسرے"], ["dusray", "دوسرے"], ["teesri", "تیسری"], ["teesray", "تیسرے"], ["chautha", "چوتھا"], ["choutha", "چوتھا"], ["chauthi", "چوتھی"], ["chouthi", "چوتھی"], ["panchwan", "پانچواں"], ["panchvi", "پانچویں"], ["chhata", "چھٹا"], ["chhati", "چھٹی"], ["saatwan", "ساتواں"], ["saatvi", "ساتویں"], ["aathwan", "آٹھواں"], ["aathvi", "آٹھویں"], ["nawan", "نواں"], ["navi", "نویں"], ["daswan", "دسواں"], ["dasvi", "دسویں"], ["gyarahwan", "گیارہواں"], ["gyarahvi", "گیارہویں"], ["barahwan", "بارہواں"], ["barahvi", "بارہویں"], ["beeswan", "بیسواں"], ["beesvi", "بیسویں"], ["first", "پہلا"], ["second", "دوسرا"], ["third", "تیسرا"], ["fourth", "چوتھا"], ["fifth", "پانچواں"], ["sixth", "چھٹا"], ["seventh", "ساتواں"], ["eighth", "آٹھواں"], ["ninth", "نواں"], ["tenth", "دسواں"], ["eleventh", "گیارہواں"], ["twelfth", "بارہواں"], ["twentieth", "بیسواں"], ["thirtieth", "تیسواں"], ["hundredth", "سوواں"], ["walid", "والد"], ["walida", "والدہ"], ["beta", "بیٹا"], ["beti", "بیٹی"], ["bacha", "بچہ"], ["bachay", "بچے"], ["aadmi", "آدمی"], ["aurat", "عورت"], ["larka", "لڑکا"], ["larki", "لڑکی"], ["sar", "سر"], ["aankh", "آنکھ"], ["aankhein", "آنکھیں"], ["kaan", "کان"], ["haath", "ہاتھ"], ["pair", "پاؤں"], ["dil", "دل"], ["zindagi", "زندگی"], ["sehat", "صحت"], ["bimari", "بیماری"], ["dawa", "دوا"], ["doctor", "ڈاکٹر"], ["hospital", "ہسپتال"], ["peer", "پیر"], ["mangal", "منگل"], ["budh", "بدھ"], ["jumerat", "جمعرات"], ["jumma", "جمعہ"], ["itwar", "اتوار"], ["mosam", "موسم"], ["mausam", "موسم"], ["barish", "بارش"], ["garmi", "گرمی"], ["sardi", "سردی"], ["hawa", "ہوا"], ["dhoop", "دھوپ"], ["chaand", "چاند"], ["sooraj", "سورج"], ["aasmaan", "آسمان"], ["zameen", "زمین"], ["khana", "کھانا"], ["pani", "پانی"], ["chai", "چائے"], ["doodh", "دودھ"], ["roti", "روٹی"], ["cheeni", "چینی"], ["aata", "آٹا"], ["chawal", "چاول"], ["kamra", "کمرہ"], ["darwaza", "دروازہ"], ["bazaar", "بازار"], ["dukan", "دکان"], ["school", "اسکول"], ["kitaab", "کتاب"], ["kitab", "کتاب"], ["daftar", "دفتر"], ["sadak", "سڑک"], ["gari", "گاڑی"], ["gaari", "گاڑی"], ["safar", "سفر"], ["manzil", "منزل"], ["parho", "پڑھو"], ["likho", "لکھو"], ["khelo", "کھیلو"], ["so", "سو"], ["jago", "جاگو"], ["utho", "اٹھو"], ["baitho", "بیٹھو"], ["khao", "کھاؤ"], ["piyo", "پیو"], ["socho", "سوچو"], ["poocho", "پوچھو"], ["pucho", "پوچھو"], ["dhoondo", "ڈھونڈو"], ["dhundo", "ڈھونڈو"], ["banao", "بناؤ"], ["banaya", "بنایا"], ["chalao", "چلاؤ"], ["chalaya", "چلایا"], ["khareedo", "خریدو"], ["becho", "بیچو"], ["kamao", "کماؤ"], ["bachao", "بچاؤ"], ["seekho", "سیکھو"], ["sikhao", "سکھاؤ"], ["parhaya", "پڑھایا"], ["samjhaya", "سمجھایا"], ["bhool", "بھول"], ["yaad", "یاد"], ["intezar", "انتظار"], ["koshish", "کوشش"], ["madad", "مدد"], ["khidmat", "خدمت"], ["mehnat", "محنت"], ["kamyabi", "کامیابی"], ["nakami", "ناکامی"], ["khushi", "خوشی"], ["gham", "غم"], ["mohabbat", "محبت"], ["nafrat", "نفرت"], ["khush", "خوش"], ["udaas", "اداس"], ["thaka", "تھکا"], ["bhooka", "بھوکا"], ["pyasa", "پیاسا"], ["mazboot", "مضبوط"], ["kamzor", "کمزور"], ["tez", "تیز"], ["sust", "سست"], ["saaf", "صاف"], ["ganda", "گندا"], ["khoobsurat", "خوبصورت"], ["zaroori", "ضروری"], ["mumkin", "ممکن"], ["namumkin", "ناممکن"], ["asal", "اصل"], ["asli", "اصلی"], ["nakli", "نقلی"], ["sacha", "سچا"], ["jhoota", "جھوٹا"], ["akela", "اکیلا"], ["saara", "سارا"], ["saari", "ساری"], ["poora", "پورا"], ["poori", "پوری"], ["aadha", "آدھا"], ["khaali", "خالی"], ["bhara", "بھرا"], ["qareeb", "قریب"], ["door", "دور"], ["upar", "اوپر"], ["neeche", "نیچے"], ["andar", "اندر"], ["bahar", "باہر"], ["saamne", "سامنے"], ["peechay", "پیچھے"], ["daayein", "دائیں"], ["baayein", "بائیں"], ["idhar", "ادھر"], ["udhar", "ادھر"], ["yahan", "یہاں"], ["wahan", "وہاں"], ["jahan", "جہاں"], ["screen", "اسکرین"], ["button", "بٹن"], ["password", "پاس ورڈ"], ["account", "اکاؤنٹ"], ["email", "ای میل"], ["message", "پیغام"], ["video", "ویڈیو"], ["photo", "تصویر"], ["tasveer", "تصویر"], ["camera", "کیمرہ"], ["mic", "مائیک"], ["speaker", "اسپیکر"], ["internet", "انٹرنیٹ"], ["wifi", "وائی فائی"], ["charge", "چارج"], ["battery", "بیٹری"], ["error", "خرابی"], ["problem", "مسئلہ"], ["solution", "حل"], ["hal", "حل"], ["tareeqa", "طریقہ"], ["tariqa", "طریقہ"], ["setting", "سیٹنگ"], ["option", "آپشن"], ["feature", "فیچر"], ["tayyar", "تیار"], ["dabao", "دباؤ"], ["haal", "حال"], ["bhoolna", "بھولنا"], ["free", "مفت"], ["muft", "مفت"], ["qeemat", "قیمت"], ["price", "قیمت"], ["payment", "ادائیگی"], ["order", "آرڈر"], ["customer", "گاہک"], ["user", "صارف"], ["support", "سپورٹ"], ["discount", "ڈسکاؤنٹ"], ["sale", "سیل"], ["offer", "آفر"], ["offers", "آفرز"], ["shopping", "شاپنگ"], ["market", "مارکیٹ"], ["delivery", "ڈیلیوری"], ["service", "سروس"], ["services", "سروسز"], ["company", "کمپنی"], ["business", "بزنس"], ["bank", "بینک"], ["card", "کارڈ"], ["cash", "کیش"], ["credit", "کریڈٹ"], ["debit", "ڈیبٹ"], ["loan", "لون"], ["salary", "تنخواہ"], ["budget", "بجٹ"], ["plan", "پلان"], ["project", "پراجیکٹ"], ["team", "ٹیم"], ["meeting", "میٹنگ"], ["office", "دفتر"], ["total", "ٹوٹل"], ["kilo", "کلو"], ["gram", "گرام"], ["liter", "لیٹر"], ["litre", "لیٹر"], ["meter", "میٹر"], ["kilometer", "کلومیٹر"], ["seconds", "سیکنڈ"], ["hour", "گھنٹہ"], ["hours", "گھنٹے"], ["percent", "فیصد"], ["dozen", "درجن"], ["online", "آن لائن"], ["offline", "آف لائن"], ["audio", "آڈیو"], ["channel", "چینل"], ["channels", "چینلز"], ["subscribe", "سبسکرائب"], ["like", "لائک"], ["likes", "لائکس"], ["share", "شیئر"], ["comment", "کمنٹ"], ["comments", "کمنٹس"], ["follow", "فالو"], ["live", "لائیو"], ["stream", "اسٹریم"], ["upload", "اپ لوڈ"], ["link", "لنک"], ["links", "لنکس"], ["click", "کلک"], ["login", "لاگ ان"], ["logout", "لاگ آؤٹ"], ["code", "کوڈ"], ["data", "ڈیٹا"], ["memory", "میموری"], ["storage", "اسٹوریج"], ["software", "سافٹ ویئر"], ["hardware", "ہارڈ ویئر"], ["keyboard", "کی بورڈ"], ["mouse", "ماؤس"], ["laptop", "لیپ ٹاپ"], ["tablet", "ٹیبلیٹ"], ["charger", "چارجر"], ["cable", "کیبل"], ["network", "نیٹ ورک"], ["server", "سرور"], ["cloud", "کلاؤڈ"], ["game", "گیم"], ["games", "گیمز"], ["player", "پلیئر"], ["music", "میوزک"], ["song", "گانا"], ["movie", "فلم"], ["news", "نیوز"], ["google", "گوگل"], ["youtube", "یوٹیوب"], ["facebook", "فیس بک"], ["whatsapp", "واٹس ایپ"], ["instagram", "انسٹاگرام"], ["tiktok", "ٹک ٹاک"], ["twitter", "ٹوئٹر"], ["call", "کال"], ["note", "نوٹ"], ["copy", "کاپی"], ["print", "پرنٹ"], ["scan", "اسکین"], ["record", "ریکارڈ"], ["save", "سیو"], ["delete", "ڈیلیٹ"], ["edit", "ایڈٹ"], ["search", "سرچ"], ["videos", "ویڈیوز"], ["photos", "تصاویر"], ["ticket", "ٹکٹ"], ["hotel", "ہوٹل"], ["restaurant", "ریسٹورنٹ"], ["menu", "مینیو"], ["bus", "بس"], ["train", "ٹرین"], ["flight", "فلائٹ"], ["airport", "ایئرپورٹ"], ["petrol", "پیٹرول"], ["diesel", "ڈیزل"], ["electric", "الیکٹرک"], ["gas", "گیس"], ["bill", "بل"], ["tax", "ٹیکس"], ["police", "پولیس"], ["court", "عدالت"], ["class", "کلاس"], ["exam", "امتحان"], ["result", "نتیجہ"], ["degree", "ڈگری"], ["job", "نوکری"], ["interview", "انٹرویو"], ["training", "ٹریننگ"], ["course", "کورس"], ["kharcha", "خرچہ"], ["kharch", "خرچ"], ["wazan", "وزن"], ["sasta", "سستا"], ["mehnga", "مہنگا"], ["mehngai", "مہنگائی"], ["aamdani", "آمدنی"], ["amdani", "آمدنی"], ["tankhwah", "تنخواہ"], ["karz", "قرض"], ["qarz", "قرض"], ["udhaar", "ادھار"], ["bachat", "بچت"], ["munafa", "منافع"], ["nuqsan", "نقصان"], ["faida", "فائدہ"], ["hisaab", "حساب"], ["hisab", "حساب"], ["parchi", "پرچی"], ["raseed", "رسید"], ["muawza", "معاوضہ"], ["kiraya", "کرایہ"], ["kiraaya", "کرایہ"], ["khurak", "خوراک"], ["libaas", "لباس"], ["kapray", "کپڑے"], ["kapra", "کپڑا"], ["joota", "جوتا"], ["jootay", "جوتے"], ["ghari", "گھڑی"], ["angothi", "انگوٹھی"], ["sona", "سونا"], ["chandi", "چاندی"], ["heera", "ہیرا"], ["moti", "موتی"], ["rupiya", "روپیہ"], ["sikka", "سکہ"], ["khula", "کھلا"], ["baki", "باقی"], ["sood", "سود"], ["sham", "شام"], ["dopahar", "دوپہر"], ["sehri", "سحری"], ["iftari", "افطاری"], ["namaz", "نماز"], ["roza", "روزہ"], ["zakat", "زکات"], ["sadqa", "صدقہ"], ["dua", "دعا"], ["gunah", "گناہ"], ["neki", "نیکی"], ["jannat", "جنت"], ["jahannum", "جہنم"], ["masjid", "مسجد"], ["mulla", "ملا"], ["imam", "امام"], ["quran", "قرآن"], ["hadees", "حدیث"], ["deen", "دین"], ["duniya", "دنیا"], ["aakhirat", "آخرت"], ["parhai", "پڑھائی"], ["likhai", "لکھائی"], ["ustaad", "استاد"], ["shagird", "شاگرد"], ["talib", "طالب"], ["ilm", "علم"], ["hunar", "ہنر"], ["maharat", "مہارت"], ["tajurba", "تجربہ"], ["mashq", "مشق"], ["imtehan", "امتحان"], ["nateeja", "نتیجہ"], ["kamyab", "کامیاب"], ["nakaam", "ناکام"], ["lagan", "لگن"], ["shauq", "شوق"], ["dilchaspi", "دلچسپی"], ["beemari", "بیماری"], ["ilaaj", "علاج"], ["dawaai", "دوائی"], ["mareez", "مریض"], ["dard", "درد"], ["bukhaar", "بخار"], ["khansi", "کھانسی"], ["zukaam", "زکام"], ["pait", "پیٹ"], ["kamar", "کمر"], ["gardan", "گردن"], ["baazu", "بازو"], ["taang", "ٹانگ"], ["ghutna", "گھٹنا"], ["ungli", "انگلی"], ["naakhun", "ناخن"], ["baal", "بال"], ["daant", "دانت"], ["munh", "منہ"], ["naak", "ناک"], ["galla", "گلا"], ["seena", "سینہ"], ["peeth", "پیٹھ"], ["khoon", "خون"], ["haddi", "ہڈی"], ["jild", "جلد"], ["pasina", "پسینہ"], ["thakawat", "تھکاوٹ"], ["neend", "نیند"], ["khwab", "خواب"], ["bhook", "بھوک"], ["pyaas", "پیاس"], ["qad", "قد"], ["umar", "عمر"], ["umr", "عمر"], ["paidaish", "پیدائش"], ["maut", "موت"], ["janaza", "جنازہ"], ["qabar", "قبر"], ["qabristan", "قبرستان"], ["khaana", "کھانا"], ["peena", "پینا"], ["nashta", "ناشتہ"], ["mehmaan", "مہمان"], ["mezbaan", "میزبان"], ["dawat", "دعوت"], ["shaadi", "شادی"], ["byah", "بیاہ"], ["talaaq", "طلاق"], ["rishta", "رشتہ"], ["mangni", "منگنی"], ["walima", "ولیمہ"], ["baraat", "بارات"], ["dulha", "دولھا"], ["dulhan", "دلہن"], ["gosht", "گوشت"], ["murgi", "مرغی"], ["machli", "مچھلی"], ["anda", "انڈا"], ["anday", "انڈے"], ["sabzi", "سبزی"], ["phal", "پھل"], ["kela", "کیلا"], ["seb", "سیب"], ["angoor", "انگور"], ["tarbooz", "تربوز"], ["khajoor", "کھجور"], ["badam", "بادام"], ["akhrot", "اخروٹ"], ["namak", "نمک"], ["mirch", "مرچ"], ["masala", "مصالحہ"], ["haldi", "ہلدی"], ["adrak", "ادرک"], ["lehsun", "لہسن"], ["pyaaz", "پیاز"], ["tamatar", "ٹماٹر"], ["aalu", "آلو"], ["gajar", "گاجر"], ["matar", "مٹر"], ["daal", "دال"], ["besan", "بیسن"], ["maida", "میدہ"], ["ghee", "گھی"], ["makhan", "مکھن"], ["dahi", "دہی"], ["lassi", "لسی"], ["sharbat", "شربت"], ["juice", "جوس"], ["coffee", "کافی"], ["makan", "مکان"], ["kitchen", "کچن"], ["bathroom", "باتھ روم"], ["chhat", "چھت"], ["deewar", "دیوار"], ["khidki", "کھڑکی"], ["parda", "پردہ"], ["parde", "پردے"], ["farsh", "فرش"], ["mez", "میز"], ["kursi", "کرسی"], ["palang", "پلنگ"], ["bistar", "بستر"], ["takiya", "تکیہ"], ["kambal", "کمبل"], ["toliya", "تولیہ"], ["sabun", "صابن"], ["shampoo", "شیمپو"], ["raasta", "راستہ"], ["pul", "پل"], ["chowk", "چوک"], ["gali", "گلی"], ["mohalla", "محلہ"], ["ilaqa", "علاقہ"], ["zila", "ضلع"], ["sooba", "صوبہ"], ["sarhad", "سرحد"], ["darya", "دریا"], ["samandar", "سمندر"], ["jheel", "جھیل"], ["pahaar", "پہاڑ"], ["maidan", "میدان"], ["jangal", "جنگل"], ["darakht", "درخت"], ["phool", "پھول"], ["beej", "بیج"], ["fasal", "فصل"], ["khet", "کھیت"], ["kheton", "کھیتوں"], ["baagh", "باغ"], ["barf", "برف"], ["aandhi", "آندھی"], ["toofan", "طوفان"], ["bijli", "بجلی"], ["garaj", "گرج"], ["chamak", "چمک"], ["badal", "بادل"], ["kohra", "کہر"], ["chhaon", "چھاؤں"], ["saaya", "سایہ"], ["kaaj", "کاج"], ["nokri", "نوکری"], ["karobar", "کاروبار"], ["tijarat", "تجارت"], ["dukaan", "دکان"], ["godam", "گودام"], ["factory", "فیکٹری"], ["mazdoor", "مزدور"], ["karkhana", "کارخانہ"], ["chhutti", "چھٹی"], ["overtime", "اوور ٹائم"], ["tarraqi", "ترقی"], ["yaar", "یار"], ["saathi", "ساتھی"], ["humsaya", "ہمسایہ"], ["padosi", "پڑوسی"], ["rishtedaar", "رشتہ دار"], ["khandan", "خاندان"], ["baradari", "برادری"], ["qaum", "قوم"], ["biradari", "برادری"], ["mard", "مرد"], ["buddha", "بوڑھا"], ["budhi", "بوڑھی"], ["jawan", "جوان"], ["ghum", "غم"], ["udaasi", "اداسی"], ["fikar", "فکر"], ["pareshani", "پریشانی"], ["tension", "ٹینشن"], ["gussa", "غصہ"], ["narazgi", "ناراضی"], ["maafi", "معافی"], ["sharm", "شرم"], ["haya", "حیا"], ["izzat", "عزت"], ["beizzati", "بے عزتی"], ["shohrat", "شہرت"], ["badnami", "بدنامی"], ["sach", "سچ"], ["jhoot", "جھوٹ"], ["dhoka", "دھوکا"], ["fareb", "فریب"], ["chori", "چوری"], ["dakaiti", "ڈکیتی"], ["qatal", "قتل"], ["jurm", "جرم"], ["saza", "سزا"], ["qaid", "قید"], ["zamanat", "ضمانت"], ["wakeel", "وکیل"], ["judge", "جج"], ["adalat", "عدالت"], ["thana", "تھانہ"], ["sipahi", "سپاہی"], ["khayal", "خیال"], ["soch", "سوچ"], ["aqal", "عقل"], ["hosh", "ہوش"], ["josh", "جوش"], ["sabr", "صبر"], ["shukar", "شکر"], ["qanaat", "قناعت"], ["lalach", "لالچ"], ["hasad", "حسد"], ["jalan", "جلن"], ["takabbur", "تکبر"], ["ghuroor", "غرور"], ["shor", "شور"], ["khamoshi", "خاموشی"], ["geet", "گیت"], ["naghma", "نغمہ"], ["shayari", "شاعری"], ["ghazal", "غزل"], ["nazm", "نظم"], ["kahani", "کہانی"], ["afsana", "افسانہ"], ["novel", "ناول"], ["drama", "ڈراما"], ["film", "فلم"], ["serial", "سیریل"], ["khel", "کھیل"], ["khiladi", "کھلاڑی"], ["match", "میچ"], ["jeet", "جیت"], ["haar", "ہار"], ["muqabla", "مقابلہ"], ["inaam", "انعام"], ["trophy", "ٹرافی"], ["medal", "میڈل"], ["captain", "کپتان"], ["coach", "کوچ"], ["referee", "ریفری"], ["cheez", "چیز"], ["cheezain", "چیزیں"], ["samaan", "سامان"], ["saaman", "سامان"], ["asbaab", "اسباب"], ["zaroorat", "ضرورت"], ["majboori", "مجبوری"], ["aasani", "آسانی"], ["sahulat", "سہولت"], ["takleef", "تکلیف"], ["araam", "آرام"], ["sukoon", "سکون"], ["guftagu", "گفتگو"], ["behes", "بحث"], ["jhagra", "جھگڑا"], ["sulah", "صلح"], ["samjhota", "سمجھوتہ"], ["waada", "وعدہ"], ["qasam", "قسم"], ["irada", "ارادہ"], ["faisla", "فیصلہ"], ["mashwara", "مشورہ"], ["raaye", "رائے"], ["raye", "رائے"], ["tajweez", "تجویز"], ["lamha", "لمحہ"], ["tareekh", "تاریخ"], ["calendar", "کیلنڈر"], ["matlab", "مطلب"], ["yani", "یعنی"], ["maslan", "مثلاً"], ["misal", "مثال"], ["misaal", "مثال"], ["wajah", "وجہ"], ["sabab", "سبب"], ["natija", "نتیجہ"], ["asar", "اثر"], ["asraat", "اثرات"], ["khabar", "خبر"], ["khabrein", "خبریں"], ["maloom", "معلوم"], ["maloomat", "معلومات"], ["pata", "پتہ"], ["shak", "شک"], ["yaqeen", "یقین"], ["gumaan", "گمان"], ["andaza", "اندازہ"], ["andaz", "انداز"], ["andaaz", "انداز"], ["andaaza", "اندازہ"], ["hasil", "حاصل"], ["tumhara", "تمہارا"], ["tumhari", "تمہاری"], ["tumhare", "تمہارے"], ["hamari", "ہماری"], ["hamare", "ہمارے"], ["unka", "ان کا"], ["unki", "ان کی"], ["unke", "ان کے"], ["inka", "ان کا"], ["inki", "ان کی"], ["inke", "ان کے"], ["iska", "اس کا"], ["iski", "اس کی"], ["iske", "اس کے"], ["uska", "اس کا"], ["uski", "اس کی"], ["uske", "اس کے"], ["teri", "تیری"], ["tere", "تیرے"], ["apne", "اپنے"], ["apna", "اپنا"], ["apni", "اپنی"], ["khud", "خود"], ["sabko", "سب کو"], ["sabne", "سب نے"], ["warna", "ورنہ"], ["isliye", "اس لیے"], ["isiliye", "اسی لیے"], ["taham", "تاہم"], ["albata", "البتہ"], ["halanke", "حالانکہ"], ["jabke", "جبکہ"], ["taake", "تاکہ"], ["jese", "جیسے"], ["jaise", "جیسے"], ["wese", "ویسے"], ["waise", "ویسے"], ["ese", "ایسے"], ["aise", "ایسے"], ["kitne", "کتنے"], ["konsa", "کون سا"], ["konsi", "کون سی"], ["konse", "کون سے"], ["kidhar", "کدھر"], ["kahin", "کہیں"], ["kyunke", "کیونکہ"], ["lagta", "لگتا"], ["lagti", "لگتی"], ["lagte", "لگتے"], ["laga", "لگا"], ["lagi", "لگی"], ["lage", "لگے"], ["lagna", "لگنا"], ["gaye", "گئے"], ["gayin", "گئیں"], ["aaye", "آئے"], ["aayin", "آئیں"], ["karein", "کریں"], ["karoon", "کروں"], ["karoge", "کرو گے"], ["rehna", "رہنا"], ["rehta", "رہتا"], ["rehti", "رہتی"], ["rehte", "رہتے"], ["chahta", "چاہتا"], ["chahti", "چاہتی"], ["chahte", "چاہتے"], ["chaho", "چاہو"], ["bolna", "بولنا"], ["bolta", "بولتا"], ["sunna", "سننا"], ["sunta", "سنتا"], ["dekhna", "دیکھنا"], ["dekhta", "دیکھتا"], ["dekhte", "دیکھتے"], ["jata", "جاتا"], ["jati", "جاتی"], ["jate", "جاتے"], ["aati", "آتی"], ["aate", "آتے"], ["khata", "کھاتا"], ["peeta", "پیتا"], ["sota", "سوتا"], ["jagta", "جاگتا"], ["hasta", "ہنستا"], ["rota", "روتا"], ["muskurahat", "مسکراہٹ"], ["hansi", "ہنسی"], ["aansu", "آنسو"], ["deni", "دینی"], ["karni", "کرنی"], ["karne", "کرنے"], ["honi", "ہونی"], ["hone", "ہونے"], ["jani", "جانی"], ["aani", "آنی"], ["kehna", "کہنا"], ["kehta", "کہتا"], ["kehti", "کہتی"], ["kehte", "کہتے"], ["kaha", "کہا"], ["kahi", "کہی"], ["sunaya", "سنایا"], ["dikhaya", "دکھایا"], ["dikhao", "دکھاؤ"], ["bataein", "بتائیں"], ["jayein", "جائیں"], ["aayein", "آئیں"], ["hogaya", "ہو گیا"], ["hogayi", "ہو گئی"], ["hogaye", "ہو گئے"], ["karliya", "کر لیا"], ["karlo", "کر لو"], ["karlein", "کر لیں"], ["lelo", "لے لو"], ["dedo", "دے دو"], ["bhejdo", "بھیج دو"], ["rakhi", "رکھی"], ["rakhe", "رکھے"], ["chala", "چلا"], ["chali", "چلی"], ["chale", "چلے"], ["chalna", "چلنا"], ["rukna", "رکنا"], ["ruka", "رکا"], ["ruki", "رکی"], ["rukay", "رکے"], ["betha", "بیٹھا"], ["bethi", "بیٹھی"], ["khara", "کھڑا"], ["khari", "کھڑی"], ["para", "پڑا"], ["pari", "پڑی"], ["pare", "پڑے"], ["milta", "ملتا"], ["milti", "ملتی"], ["milte", "ملتے"], ["milay", "ملے"], ["milenge", "ملیں گے"], ["milega", "ملے گا"], ["milegi", "ملے گی"], ["aayega", "آئے گا"], ["aayegi", "آئے گی"], ["aayenge", "آئیں گے"], ["jayega", "جائے گا"], ["jayegi", "جائے گی"], ["jayenge", "جائیں گے"], ["karega", "کرے گا"], ["karegi", "کرے گی"], ["karunga", "کروں گا"], ["jaunga", "جاؤں گا"], ["aaunga", "آؤں گا"], ["dunga", "دوں گا"], ["lunga", "لوں گا"], ["kahunga", "کہوں گا"], ["bolunga", "بولوں گا"], ["dekhunga", "دیکھوں گا"], ["sununga", "سنوں گا"], ["bhejunga", "بھیجوں گا"], ["rakhunga", "رکھوں گا"], ["dega", "دے گا"], ["degi", "دے گی"], ["denge", "دیں گے"], ["lega", "لے گا"], ["legi", "لے گی"], ["lenge", "لیں گے"], ["kahega", "کہے گا"], ["bolega", "بولے گا"], ["dekhega", "دیکھے گا"], ["sunega", "سنے گا"], ["bhejega", "بھیجے گا"], ["rakhega", "رکھے گا"], ["khayega", "کھائے گا"], ["piyega", "پیے گا"], ["soyega", "سوئے گا"], ["uthega", "اٹھے گا"], ["baithega", "بیٹھے گا"], ["chalega", "چلے گا"], ["chalegi", "چلے گی"], ["rukega", "رکے گا"], ["pyara", "پیارا"], ["pyari", "پیاری"], ["pyare", "پیارے"], ["mazaydar", "مزے دار"], ["mazedar", "مزے دار"], ["dilchasp", "دلچسپ"], ["ajeeb", "عجیب"], ["khaas", "خاص"], ["mashhoor", "مشہور"], ["badnaam", "بدنام"], ["ameer", "امیر"], ["ghareeb", "غریب"], ["gareeb", "غریب"], ["tang", "تنگ"], ["gehra", "گہرا"], ["uncha", "اونچا"], ["neecha", "نیچا"], ["lamba", "لمبا"], ["chhota", "چھوٹا"], ["mota", "موٹا"], ["patla", "پتلا"], ["dubla", "دبلا"], ["taaza", "تازہ"], ["purani", "پرانی"], ["purane", "پرانے"], ["naye", "نئے"], ["acchi", "اچھی"], ["acche", "اچھے"], ["achi", "اچھی"], ["ache", "اچھے"], ["buri", "بری"], ["bure", "برے"], ["sakht", "سخت"], ["naram", "نرم"], ["garam", "گرم"], ["thanda", "ٹھنڈا"], ["thandi", "ٹھنڈی"], ["meetha", "میٹھا"], ["karwa", "کڑوا"], ["khatta", "کھٹا"], ["namkeen", "نمکین"], ["peshawar", "پشاور"], ["quetta", "کوئٹہ"], ["multan", "ملتان"], ["faisalabad", "فیصل آباد"], ["rawalpindi", "راولپنڈی"], ["gujranwala", "گوجرانوالہ"], ["sialkot", "سیالکوٹ"], ["hyderabad", "حیدرآباد"], ["sukkur", "سکھر"], ["mardan", "مردان"], ["abbottabad", "ایبٹ آباد"], ["murree", "مری"], ["swat", "سوات"], ["gilgit", "گلگت"], ["skardu", "سکردو"], ["punjab", "پنجاب"], ["sindh", "سندھ"], ["balochistan", "بلوچستان"], ["kashmir", "کشمیر"], ["sim", "سم"], ["package", "پیکج"], ["balance", "بیلنس"], ["recharge", "ریچارج"], ["signal", "سگنل"], ["tower", "ٹاور"], ["generator", "جنریٹر"], ["ups", "یو پی ایس"], ["inverter", "انورٹر"], ["solar", "سولر"], ["panel", "پینل"], ["pankha", "پنکھا"], ["check", "چیک"], ["report", "رپورٹ"], ["list", "لسٹ"], ["page", "پیج"], ["gallery", "گیلری"], ["folder", "فولڈر"], ["drive", "ڈرائیو"], ["restore", "ریسٹور"], ["restart", "ری اسٹارٹ"], ["start", "اسٹارٹ"], ["stop", "اسٹاپ"], ["play", "پلے"], ["pause", "پاز"], ["volume", "والیوم"], ["brightness", "برائٹنس"], ["silent", "سائلنٹ"], ["vibrate", "وائبریٹ"], ["alarm", "الارم"], ["reminder", "ریمائنڈر"], ["timer", "ٹائمر"], ["fridge", "فریج"], ["tv", "ٹی وی"], ["remote", "ریموٹ"], ["antenna", "اینٹینا"], ["dish", "ڈش"], ["kg", "کلوگرام"], ["km", "کلومیٹر"], ["cm", "سینٹی میٹر"], ["mm", "ملی میٹر"], ["mg", "ملی گرام"], ["ml", "ملی لیٹر"], ["gb", "گیگا بائٹ"], ["mb", "میگا بائٹ"], ["kb", "کلو بائٹ"], ["tb", "ٹیرا بائٹ"], ["mph", "میل فی گھنٹہ"], ["plus", "جمع"], ["minus", "منفی"], ["equals", "برابر"], ["equal", "برابر"], ["ratio", "نسبت"]];
const NUM_0_99 = ["صفر", "ایک", "دو", "تین", "چار", "پانچ", "چھ", "سات", "آٹھ", "نو", "دس", "گیارہ", "بارہ", "تیرہ", "چودہ", "پندرہ", "سولہ", "سترہ", "اٹھارہ", "انیس", "بیس", "اکیس", "بائیس", "تئیس", "چوبیس", "پچیس", "چھبیس", "ستائیس", "اٹھائیس", "انتیس", "تیس", "اکتیس", "بتیس", "تینتیس", "چونتیس", "پینتیس", "چھتیس", "سینتیس", "اڑتیس", "انتالیس", "چالیس", "اکتالیس", "بیالیس", "تینتالیس", "چوالیس", "پینتالیس", "چھیالیس", "سینتالیس", "اڑتالیس", "انچاس", "پچاس", "اکاون", "باون", "ترپن", "چون", "پچپن", "چھپن", "ستاون", "اٹھاون", "انسٹھ", "ساٹھ", "اکسٹھ", "باسٹھ", "تریسٹھ", "چونسٹھ", "پینسٹھ", "چھیاسٹھ", "سڑسٹھ", "اڑسٹھ", "انہتر", "ستر", "اکہتر", "بہتر", "تہتر", "چوہتر", "پچھتر", "چھہتر", "ستتر", "اٹھتر", "اناسی", "اسی", "اکاسی", "بیاسی", "تراسی", "چوراسی", "پچاسی", "چھیاسی", "ستاسی", "اٹھاسی", "نواسی", "نوے", "اکانوے", "بانوے", "ترانوے", "چورانوے", "پچانوے", "چھیانوے", "ستانوے", "اٹھانوے", "ننانوے"];
const ORDINALS = [[1, "پہلا"], [2, "دوسرا"], [3, "تیسرا"], [4, "چوتھا"], [5, "پانچواں"], [6, "چھٹا"], [7, "ساتواں"], [8, "آٹھواں"], [9, "نواں"], [10, "دسواں"], [100, "سوواں"]];
const MONTHS = [["january", "جنوری"], ["jan", "جنوری"], ["janwari", "جنوری"], ["february", "فروری"], ["feb", "فروری"], ["farwari", "فروری"], ["march", "مارچ"], ["mar", "مارچ"], ["april", "اپریل"], ["apr", "اپریل"], ["may", "مئی"], ["mai", "مئی"], ["june", "جون"], ["jun", "جون"], ["july", "جولائی"], ["jul", "جولائی"], ["august", "اگست"], ["aug", "اگست"], ["september", "ستمبر"], ["sep", "ستمبر"], ["sept", "ستمبر"], ["october", "اکتوبر"], ["oct", "اکتوبر"], ["november", "نومبر"], ["nov", "نومبر"], ["december", "دسمبر"], ["dec", "دسمبر"], ["disambar", "دسمبر"]];
const LETTER = [["a", "اے"], ["b", "بی"], ["c", "سی"], ["d", "ڈی"], ["e", "ای"], ["f", "ایف"], ["g", "جی"], ["h", "ایچ"], ["i", "آئی"], ["j", "جے"], ["k", "کے"], ["l", "ایل"], ["m", "ایم"], ["n", "این"], ["o", "او"], ["p", "پی"], ["q", "کیو"], ["r", "آر"], ["s", "ایس"], ["t", "ٹی"], ["u", "یو"], ["v", "وی"], ["w", "ڈبلیو"], ["x", "ایکس"], ["y", "وائی"], ["z", "زیڈ"]];
const SPOKEN_WORDS = [["com", "کام"], ["net", "نیٹ"], ["org", "آرگ"], ["gmail", "جی میل"], ["www", "ڈبلیو ڈبلیو ڈبلیو"], ["pk", "پی کے"], ["io", "آئی او"], ["ai", "اے آئی"]];
const ABBREV = [["\\bDr\\.?(?![A-Za-z])", "ڈاکٹر"], ["\\bMr\\.?(?![A-Za-z])", "مسٹر"], ["\\bMrs\\.?(?![A-Za-z])", "مسز"], ["\\bMs\\.?(?![A-Za-z])", "مس"], ["\\bProf\\.?(?![A-Za-z])", "پروفیسر"], ["(?i)\\betc\\.?(?![A-Za-z])", "وغیرہ"], ["(?i)\\bvs\\.?(?![A-Za-z])", "بمقابلہ"], ["(?i)\\be\\.g\\.?(?![A-Za-z])", "مثال کے طور پر"], ["(?i)\\bi\\.e\\.?(?![A-Za-z])", "یعنی"], ["(?i)\\bapprox\\.?(?![A-Za-z])", "تقریباً"], ["(?i)\\bgovt\\.?(?![A-Za-z])", "حکومت"], ["(?i)\\bdept\\.?(?![A-Za-z])", "شعبہ"]];
const UNITS = [["km/h", "کلومیٹر فی گھنٹہ"], ["mph", "میل فی گھنٹہ"], ["kg", "کلوگرام"], ["mg", "ملی گرام"], ["km", "کلومیٹر"], ["cm", "سینٹی میٹر"], ["mm", "ملی میٹر"], ["ml", "ملی لیٹر"], ["gb", "گیگا بائٹ"], ["mb", "میگا بائٹ"], ["kb", "کلو بائٹ"], ["tb", "ٹیرا بائٹ"], ["g", "گرام"], ["m", "میٹر"], ["l", "لیٹر"], ["inch", "انچ"], ["inches", "انچ"], ["ft", "فٹ"], ["feet", "فٹ"]];
const FRACTION_SPECIAL = [[1, 2, "آدھا"], [1, 4, "ایک چوتھائی"], [3, 4, "تین چوتھائی"], [1, 3, "ایک تہائی"], [2, 3, "دو تہائی"]];
const UNICODE_FRACTIONS = [["½", "1/2"], ["¼", "1/4"], ["¾", "3/4"], ["⅓", "1/3"], ["⅔", "2/3"], ["⅕", "1/5"], ["⅖", "2/5"], ["⅗", "3/5"], ["⅘", "4/5"], ["⅛", "1/8"]];
const OPS = [["+", "جمع"], ["-", "منفی"], ["−", "منفی"], ["×", "ضرب"], ["*", "ضرب"], ["÷", "تقسیم"], ["/", "تقسیم"]];
const CMP = [["<", "چھوٹا"], [">", "بڑا"], ["≤", "چھوٹا یا برابر"], ["≥", "بڑا یا برابر"], ["≠", "برابر نہیں"]];
const LEFTOVER_SYMBOLS = [["±", "جمع منفی"], ["∓", "منفی جمع"], ["≠", "برابر نہیں"], ["≤", "چھوٹا یا برابر"], ["≥", "بڑا یا برابر"], ["×", "ضرب"], ["÷", "تقسیم"], ["−", "منفی"], ["=", "برابر"], ["+", "جمع"], ["<", "چھوٹا"], [">", "بڑا"]];
const SYMBOL_WORDS = [["&", " اور "], ["%", " فیصد "], ["$", " ڈالر "], ["€", " یورو "], ["£", " پاؤنڈ "], ["₹", " روپے "], ["₨", " روپے "], ["¥", " ین "], ["¢", " سینٹ "], ["@", " ایٹ "], ["#", " نمبر "], ["*", " ستارہ "], ["~", " تقریباً "], ["°", " ڈگری "], ["•", "، "], ["·", "، "], ["|", "، "], ["“", "\""], ["”", "\""], ["‘", "'"], ["’", "'"], ["′", "'"], ["″", "\""], ["–", "-"], ["—", "-"], ["―", "-"], ["[", "("], ["]", ")"], ["{", "("], ["}", ")"], ["_", " "]];
const SENT_END = "۔؟?!.؛;";
const CLOSERS = "\"'”’»)]";
const ABBREV_END = ["approx", "dept", "dr", "etc", "govt", "mr", "mrs", "ms", "no", "prof", "rs", "st", "vs"];
const ND_STARTS = [48, 1632, 1776, 1984, 2406, 2534, 2662, 2790, 2918, 3046, 3174, 3302, 3430, 3558, 3664, 3792, 3872, 4160, 4240, 6112, 6160, 6470, 6608, 6784, 6800, 6992, 7088, 7232, 7248, 42528, 43216, 43264, 43472, 43504, 43600, 44016, 65296, 66720, 68912, 69734, 69872, 69942, 70096, 70384, 70736, 70864, 71248, 71360, 71472, 71904, 72016, 72784, 73040, 73120, 73552, 92768, 92864, 93008, 120782, 120792, 120802, 120812, 120822, 123200, 123632, 124144, 125264, 130032];

const SYM2ID = new Map(SYMBOLS.map((s, i) => [s, i]));
const SYM_SET = new Set(SYMBOLS);
const VARIANTS_MAP = new Map(VARIANTS);
const TECH_MAP = new Map(TECH);
const HINTS_MAP = new Map(HINTS);
const ROMAN_MAP = new Map(ROMAN);
const ORDINALS_MAP = new Map(ORDINALS);
const MONTHS_MAP = new Map(MONTHS);
const LETTER_MAP = new Map(LETTER);
const SPOKEN_WORDS_MAP = new Map(SPOKEN_WORDS);
const UNIT_WORDS_MAP = new Map(UNITS);
const OPS_MAP = new Map(OPS);
const CMP_MAP = new Map(CMP);
const SYMBOL_WORDS_MAP = new Map(SYMBOL_WORDS);
const FRACTION_SPECIAL_MAP = new Map(
  FRACTION_SPECIAL.map(([n, d, w]) => [n + "," + d, w]));
const MONTH_NAMES = [...new Set(MONTHS.map(([, w]) => w))];
const MONTHS_ALT = MONTHS.map(([m]) => m)
  .sort((a, b) => b.length - a.length).join("|");
const UNITS_ALT = UNITS.map(([u]) =>
  u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const AMT = "\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?";
const NUM = "(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)";

const _DIGIT_RE = rx(String.raw`\d`);
const _ASCII_LETTER_RE = rx("[A-Za-z]");
const _ROMAN_RE = rx(String.raw`[A-Za-z]+|\d+`, "g");
const _SPELL_NUM_RE = rx(String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)+|\d+`, "g");
const _ABBREV_RES = ABBREV.map(([p, w]) => [rx(p, "g"), w]);
const _EMAIL_RE = rx(String.raw`\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b`, "g");
const _URL_RE = rx(String.raw`(?i)\b(?:https?://|www\.)[^\s]+`, "g");
const _PHONE_RE = rx(String.raw`\+92[\s-]?3\d{2}[\s-]?\d{7}\b|\b03\d{2}[\s-]?\d{7}\b`, "g");
const _MIXED_FRAC_RE = rx(String.raw`(?<![\d/])(\d+)\s+(\d+)\s*/\s*(\d+)(?![\d/])`, "g");
const _SIMPLE_FRAC_RE = rx(String.raw`(?<![\d/])(\d+)\s*/\s*(\d+)(?![\d/])`, "g");
const _UNICODE_FRAC_RES = UNICODE_FRACTIONS.map(([ch, frac]) =>
  [ch, frac, rx("(\\d+)\\s*" + ch, "g")]);
const _TEMP_RE = rx(String.raw`(?<![\dA-Za-z])(-)?(\d+(?:\.\d+)?)\s*°\s*([CF])\b`, "gi");
const _MEASURE_RE = rx(
  String.raw`\b(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(${UNITS_ALT})\b`, "gi");
const _MONTH_RANGE1_RE = rx(
  String.raw`(?i)\b(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+(${MONTHS_ALT})\.?(?:\s+(\d{4}))?\b`, "g");
const _MONTH_RANGE2_RE = rx(
  String.raw`(?i)\b(${MONTHS_ALT})\.?\s+(\d{1,2})\s*[-–—]\s*(\d{1,2})(?:,?\s+(\d{4}))?\b`, "g");
const _ORD_RANGE_RE = rx(String.raw`\b(\d+)(?:st|nd|rd|th)\s*[-–—]\s*(\d+)(?:st|nd|rd|th)\b`, "gi");
const _TIME_RANGE_RE = rx(String.raw`\b(\d{1,2}):(\d{2})(?:\s*([AaPp]\.?[Mm]\.?))?\s*[-–—]\s*(\d{1,2}):(\d{2})(?:\s*([AaPp]\.?[Mm]\.?))?\b`, "g");
const _RATIO_EXPLICIT_RE = rx(String.raw`(?i)\b(?:aspect\s+ratio|ratio)\s+(${NUM}(?:\s*:\s*${NUM})+)`, "g");
const _RATIO_RE = rx(String.raw`(?<![\d:])${NUM}(?:\s*:\s*${NUM}){1,2}(?![\d:])(?:\s+(?i:ratio)\b)?`, "g");
const _COLON_SPLIT_RE = rx(String.raw`\s*:\s*`);
const _SPACED_COLON_RE = rx(String.raw`\s:\s|\s: | :`);
const _RATIO_TAIL_RE = rx(String.raw`(?i)\bratio$`);
const _RATIO_TAIL_SUB_RE = rx(String.raw`(?i)\s+ratio$`, "g");
const _EQUATION_RE = rx(String.raw`(?<![\dA-Za-z])(-)?(${NUM})\s*([+\-−×÷*/])\s*(-)?(${NUM})\s*=\s*(-)?(${NUM})\b`, "g");
const _RANGE_RE = rx(
  String.raw`(?<![\d/.\-])(?:(?P<prefix>(?i:rs\.?|pkr|usd)|\$|₨)[ ]?)?` +
  String.raw`(?P<s1>-)?(?P<a>${NUM})(?:[ ]?(?P<u1>${UNITS_ALT}|%|°[CF])(?![A-Za-z]))?` +
  String.raw`(?P<sep>\s*[-–—−]\s*)(?P<s2>-)?(?P<b>${NUM})` +
  String.raw`(?:[ ]?(?P<suffix>${UNITS_ALT}|%|°[CF]|(?i:rs\.?|pkr|rupees?|dollars?))(?![A-Za-z]))?` +
  String.raw`(?![\d/])(?![-/]\d)(?!\s*=)`, "gi");
const _CMP_RE = rx(String.raw`(?<![\dA-Za-z])(-)?(${NUM})\s*(≤|≥|≠|<|>)\s*(-)?(${NUM})\b`, "g");
const _BINARY_RE = rx(String.raw`(?<![\dA-Za-z])(-)?(${NUM})\s*([+×÷*])\s*(-)?(${NUM})\b`, "g");
const _BINARY_MINUS_RE = rx(String.raw`(?<![\dA-Za-z])(-)?(${NUM})\s+([-−])\s+(-)?(${NUM})\b`, "g");
const _PLUSMINUS_RE = rx(String.raw`±\s*(-)?(${NUM})`, "g");
const _MINUSPLUS_RE = rx(String.raw`∓\s*(-)?(${NUM})`, "g");
const _UNARY_MINUS_RE = rx(String.raw`(?<![\dA-Za-z])-\s?(${NUM})(?!\s*°)`, "g");
const _UNARY_PLUS_RE = rx(String.raw`(?<![\dA-Za-z])\+\s?(${NUM})`, "g");
const _SPACE_COLLAPSE_RE = rx(String.raw`[ \t]+`, "g");
const _HUGE_DIGITS_RE = rx(String.raw`\d{21,}(?:(?:st|nd|rd|th)(?![A-Za-z]))?`, "gi");
const _HUGE_GROUPED_RE = rx(String.raw`(?:\d{1,3},){8,}\d{3}`, "g");
const _RS_CURRENCY_RE = rx(
  String.raw`(?i)\b(?:rs\.?|pkr)\s*(${AMT})|₨\s*(${AMT})|\b(${AMT})\s*(?:rs\.?|pkr|rupees?)\b`, "g");
const _DOLLAR_CURRENCY_RE = rx(
  String.raw`\$\s*(${AMT})|\b(${AMT})\s*\$|\bUSD\s*(${AMT})|\b(${AMT})\s*dollars?\b`, "gi");
const _PERCENT_RE = rx(String.raw`(\d+(?:\.\d+)?)\s*[%٪]`, "g");
const _ISO_DATE_RE = rx(String.raw`\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b`, "g");
const _DMY_DATE_RE = rx(String.raw`\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b`, "g");
const _DATE1_RE = rx(
  String.raw`(?i)\b(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTHS_ALT})\.?(?:\s+(\d{4}))?\b`, "g");
const _DATE2_RE = rx(
  String.raw`(?i)\b(${MONTHS_ALT})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b`, "g");
const _ORDINAL_RE = rx(String.raw`\b(\d{1,3}(?:,\d{3})+|\d+)(?:st|nd|rd|th)\b`, "gi");
const _TIME_RE = rx(String.raw`\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AaPp]\.?[Mm]\.?))?\b`, "g");
const _URDU_DIGIT_RE = rx(String.raw`[\u06f0-\u06f9]`);
const _FENCED_RE = rx("```[^\\n]*\\n.*?```", "gs");
const _FENCED_OPEN_RE = rx("```[^\\n]*\\n.*\\Z", "gs");
const _IMAGE_RE = rx(String.raw`!\[([^\]]*)\]\([^)]*\)`, "g");
const _LINK_RE = rx(String.raw`\[([^\]]+)\]\([^)]*\)`, "g");
const _INLINE_CODE_RE = rx("`([^`]+)`", "g");
const _BR_RE = rx(String.raw`(?i)<br\s*/?>`, "g");
const _HTML_TAG_RE = rx(String.raw`</?[A-Za-z][^>]*>`, "g");
const _TABLE_SEP_RE = rx(String.raw`(?m)^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$`, "g");
const _HEADING_RE = rx(String.raw`(?m)^\s{0,3}#{1,6}\s+`, "g");
const _BLOCKQUOTE_RE = rx(String.raw`(?m)^\s*>\s?`, "g");
const _BULLET_RE = rx(String.raw`(?m)^\s*[-*+•]\s+`, "g");
const _HR_RE = rx(String.raw`(?m)^\s*(?:-{3,}|\*{3,}|_{3,})\s*$`, "g");
const _BOLD_STAR_RE = rx(String.raw`\*\*([^*]+)\*\*`, "g");
const _BOLD_UNDER_RE = rx(String.raw`__([^_]+)__`, "g");
const _STRIKE_RE = rx(String.raw`~~([^~]+)~~`, "g");
const _ITALIC_STAR_RE = rx(String.raw`(?<!\w)\*([^*\n]+)\*(?!\w)`, "g");
const _ITALIC_UNDER_RE = rx(String.raw`(?<!\w)_([^_\n]+)_(?!\w)`, "g");
const _ARROW_RE = rx(String.raw`\s*(?:->|→|=>|⇒)\s*`, "g");
const _EMOJI_DETECT_RE = rx(
  String.raw`[\u00a6\u00a9\u00ae\u0482\u0580-\u058f\u060e\u060f\u06de\u06e9` +
  String.raw`\u06fd\u06fe\u07f6\u0900-\u1fff\u2000-\u200b\u200e-\uffff]` +
  String.raw`|[^\x00-\uffff]`);
const _EMOTICON_RE = rx(String.raw`(?:^|\s)(?:[:;=8xX][-o^']?[)D(Pp/\\|]|<3)(?=\s|$)`, "g");
const _ZWJ_RE = rx(String.raw`(?<![\u0600-\u06FF])\u200d|\u200d(?![\u0600-\u06FF])`, "g");
const _NEWLINE_PAUSE_RE = rx(String.raw`(?<=\S)(?<![۔؟?!.؛:])\s*\n+\s*`, "g");
const _NEWLINE_RE = rx(String.raw`\s*\n+\s*`, "g");
const _TECH_RES = TECH.map(([k, v]) => [rx("\\b" + k + "\\b", "g"), k, v]);
const _HINT_RES = HINTS.map(([k, v]) =>
  [rx("(?<!\\S)" + k + "(?!\\S)", "g"), k, v]);
const _SENT_SPLIT_RE = rx(String.raw`\n+`);
const _WS_RUN_RE = rx(String.raw`\s+`, "g");
const _CLAUSE_SPLIT_RE = rx(String.raw`(?<=[،,؛;:])\s+`);

function _romanToUrdu(text) {
  if (!search(_ASCII_LETTER_RE, text)) return text;
  // "second" is ambiguous: after a number it is the unit سیکنڈ
  // ("5 second"), otherwise the ordinal دوسرا ("second chance").
  let prev = "";
  return sub(_ROMAN_RE, m => {
    const word = m[0].toLowerCase();
    const out = (word === "second" || word === "seconds") &&
      (/^\d+$/.test(prev) || ["ek", "do", "teen", "chaar", "paanch", "chhe",
        "saat", "aath", "nau", "das"].includes(prev))
      ? "سیکنڈ"
      : (ROMAN_MAP.has(word) ? ROMAN_MAP.get(word) : m[0]);
    prev = word;
    return out;
  }, text);
}

function _digitsWords(s) {
  return [...s].filter(c => ND_RE.test(c))
    .map(c => NUM_0_99[digitValue(c)]).join(" ");
}
function _numWords(n) {
  if (n >= 10 ** 15) return _digitsWords(String(n));
  if (n < 100) return NUM_0_99[n];
  const parts = [];
  for (const [scale, word] of [[10 ** 12, "کھرب"], [10 ** 9, "ارب"],
      [10000000, "کروڑ"], [100000, "لاکھ"], [1000, "ہزار"], [100, "سو"]]) {
    if (n >= scale) {
      const q = Math.floor(n / scale);
      n = n % scale;
      parts.push((q > 1 || scale === 100 ? _numWords(q) + " " : "") + word);
    }
  }
  if (n) parts.push(NUM_0_99[n]);
  return parts.join(" ");
}
function _ordinalWords(n) {
  if (ORDINALS_MAP.has(n)) return ORDINALS_MAP.get(n);
  const words = _numWords(n).split(" ");
  words[words.length - 1] += "واں";
  return words.join(" ");
}
function _decimalWords(s) {
  const parts = rep(s, ",", "").split(".");
  const whole = parts[0].replace(/^0+/, "") || "0";
  let out = whole.length > 15 ? _digitsWords(whole)
    : _numWords(parseInt(whole, 10));
  for (const frac of parts.slice(1)) { // also version numbers: 2.1.5
    out += " اعشاریہ " + _digitsWords(frac);
  }
  return out;
}
function _spellNumbers(text) {
  if (!search(_DIGIT_RE, text)) return text;
  return sub(_SPELL_NUM_RE, m => _decimalWords(m[0]), text);
}

function _money(amount, unit, subunit) {
  const clean = rep(amount, ",", "");
  const dot = clean.indexOf(".");
  const whole = dot < 0 ? clean : clean.slice(0, dot);
  const frac = dot < 0 ? "" : clean.slice(dot + 1);
  const cents = frac ? parseInt((frac + "00").slice(0, 2), 10) : 0;
  if (whole.replace(/^0+/, "").length > 15) {
    const out = _digitsWords(whole) + " " + unit[1];
    return out + (cents ? " " + _numWords(cents) + " " + subunit : "");
  }
  const n = parseInt(whole, 10);
  let out = _numWords(n) + " " + (n === 1 ? unit[0] : unit[1]);
  if (cents) out += " " + _numWords(cents) + " " + subunit;
  return out;
}
function _dateWords(day, month, year) {
  let out = _numWords(day) + " " +
    MONTHS_MAP.get(month.toLowerCase().replace(/\.+$/, ""));
  if (year) out += " " + _numWords(year);
  return out;
}
function _timeWords(hour, minute, meridiem) {
  let period, h12;
  if (meridiem) {
    period = meridiem.toLowerCase().startsWith("a") ? "صبح"
      : hour === 12 ? "دوپہر" : hour < 7 ? "شام" : "رات";
    h12 = hour % 12 || 12;
  } else if (hour === 0) { period = "رات"; h12 = 12; }
  else if (hour < 12) { period = "صبح"; h12 = hour; }
  else if (hour === 12) { period = "دوپہر"; h12 = 12; }
  else if (hour < 19) { period = "شام"; h12 = hour - 12; }
  else { period = "رات"; h12 = hour - 12; }
  let out = period + " " + _numWords(h12);
  out += minute === 0 ? " بجے" : " بج کر " + _numWords(minute) + " منٹ";
  return out;
}

function _spokenToken(tok) {
  const low = tok.toLowerCase();
  if (SPOKEN_WORDS_MAP.has(low)) return SPOKEN_WORDS_MAP.get(low);
  if (ROMAN_MAP.has(low)) return ROMAN_MAP.get(low);
  if (TECH_MAP.has(tok)) return TECH_MAP.get(tok);
  const out = [];
  for (const ch of tok) {
    if (LETTER_MAP.has(ch.toLowerCase())) out.push(LETTER_MAP.get(ch.toLowerCase()));
    else if (ND_RE.test(ch)) out.push(NUM_0_99[digitValue(ch)]);
  }
  return out.join(" ");
}
function _spokenAddress(s) {
  s = s.replace(/^https?:\/\//i, "").replace(/[.,!?؛؟]+$/, "");
  s = rep(s, "@", " ایٹ ");
  s = rep(s, ".", " ڈاٹ ");
  s = rep(s, "/", " سلیش ");
  s = rep(s, "-", " ڈیش ");
  s = rep(s, "_", " انڈر اسکور ");
  s = rep(s, "+", " پلس ");
  return pySplit(s).map(t =>
    /^[A-Za-z0-9]+$/.test(t) ? _spokenToken(t) : t).join(" ");
}
function _spoken(text) {
  if (text.includes("@")) {
    text = sub(_EMAIL_RE, m => _spokenAddress(m[0]), text);
  }
  const low = text.toLowerCase();
  if (text.includes("://") || low.includes("www.")) {
    text = sub(_URL_RE, m => _spokenAddress(m[0]), text);
  }
  if (text.includes("03") || text.includes("+92")) {
    text = sub(_PHONE_RE, m => {
      const s = m[0];
      return (s.startsWith("+") ? "پلس " : "") +
        [...s].filter(c => DIGIT_RE.test(c))
          .map(d => NUM_0_99[digitValue(d)]).join(" ");
    }, text);
  }
  if (["Dr", "Mr", "Ms", "Prof"].some(s => text.includes(s)) ||
      ["etc", "vs", "e.g", "i.e", "approx", "govt", "dept"]
        .some(s => low.includes(s))) {
    for (const [pat, word] of _ABBREV_RES) text = sub(pat, word, text);
  }
  return text;
}

function _fractionWords(num, den) {
  const key = num + "," + den;
  if (FRACTION_SPECIAL_MAP.has(key)) return FRACTION_SPECIAL_MAP.get(key);
  return _numWords(num) + " بٹا " + _numWords(den);
}
function _mixedWords(whole, num, den) {
  if (num === 1 && den === 2) {
    if (whole === 1) return "ڈیڑھ";
    if (whole === 2) return "ڈھائی";
    return "ساڑھے " + _numWords(whole);
  }
  if (num === 1 && den === 4) return "سوا " + _numWords(whole);
  if (num === 3 && den === 4) return "پونے " + _numWords(whole + 1);
  return _numWords(whole) + " " + _fractionWords(num, den);
}
function _fractions(text) {
  if (!text.includes("/") &&
      !UNICODE_FRACTIONS.some(([ch]) => text.includes(ch))) return text;
  for (const [ch, frac, pat] of _UNICODE_FRAC_RES) {
    if (text.includes(ch)) {
      text = sub(pat, m => m[1] + " " + frac, text);
      text = rep(text, ch, frac);
    }
  }
  text = sub(_MIXED_FRAC_RE, m => {
    if (Math.max(m[1].length, m[2].length, m[3].length) > 15) return m[0];
    const whole = parseInt(m[1], 10), num = parseInt(m[2], 10),
      den = parseInt(m[3], 10);
    return den && num < den ? _mixedWords(whole, num, den) : m[0];
  }, text);
  return sub(_SIMPLE_FRAC_RE, m => {
    if (Math.max(m[1].length, m[2].length) > 15) return m[0];
    const num = parseInt(m[1], 10), den = parseInt(m[2], 10);
    if (!den || !(num < den || den <= 10)) return m[0]; // likely a date
    return _fractionWords(num, den);
  }, text);
}

function _measurements(text) {
  if (!search(_DIGIT_RE, text)) return text;
  if (text.includes("°")) {
    text = sub(_TEMP_RE, m => {
      let words = _decimalWords(m[2]);
      if (m[1]) words = "منفی " + words;
      return words + (m[3].toUpperCase() === "C"
        ? " ڈگری سینٹی گریڈ" : " ڈگری فارن ہائیٹ");
    }, text);
  }
  return sub(_MEASURE_RE, m =>
    _decimalWords(m[1]) + " " + UNIT_WORDS_MAP.get(m[2].toLowerCase()), text);
}

function _signedWords(sign, amount) {
  return (sign ? "منفی " : "") + _decimalWords(amount);
}
function _rangesMath(text) {
  const hasDigit = search(_DIGIT_RE, text);
  const hasDash = ["-", "–", "—", "−"].some(c => text.includes(c));
  const hasColon = text.includes(":");
  if (hasDash && hasDigit && search(_ASCII_LETTER_RE, text)) {
    const low = text.toLowerCase();
    if (MONTHS.some(([mn]) => low.includes(mn))) {
      text = sub(_MONTH_RANGE1_RE, m =>
        _numWords(parseInt(m[1], 10)) + " سے " +
        _dateWords(parseInt(m[2], 10), m[3],
          m[4] ? parseInt(m[4], 10) : null), text);
      text = sub(_MONTH_RANGE2_RE, m =>
        _numWords(parseInt(m[2], 10)) + " سے " +
        _dateWords(parseInt(m[3], 10), m[1],
          m[4] ? parseInt(m[4], 10) : null), text);
    }
    if (["st", "nd", "rd", "th"].some(s => low.includes(s))) {
      text = sub(_ORD_RANGE_RE, m =>
        Math.max(m[1].length, m[2].length) > 15 ? m[0]
          : _ordinalWords(parseInt(m[1], 10)) + " سے " +
            _ordinalWords(parseInt(m[2], 10)), text);
    }
  }
  if (hasColon && hasDash) {
    text = sub(_TIME_RANGE_RE, m => {
      const h1 = parseInt(m[1], 10), m1 = parseInt(m[2], 10);
      let mer1 = m[3];
      const h2 = parseInt(m[4], 10), m2 = parseInt(m[5], 10), mer2 = m[6];
      if (Math.max(h1, h2) > 23 || Math.max(m1, m2) > 59) return m[0];
      if (mer2 && !mer1 && mer2.toLowerCase().startsWith("p") && h1 < h2) {
        mer1 = "AM"; // 9:00-5:00 PM = morning to evening
      }
      return _timeWords(h1, m1, mer1) + " سے " + _timeWords(h2, m2, mer2);
    }, text);
  }
  if (hasColon && hasDigit) {
    const ratioWords = parts =>
      parts.map(p => _decimalWords(p)).join(" نسبت ");
    if (text.toLowerCase().includes("ratio")) {
      text = sub(_RATIO_EXPLICIT_RE, m =>
        ratioWords(m[1].split(_COLON_SPLIT_RE)), text);
    }
    const ratio = m => {
      const parts = m[0].split(_COLON_SPLIT_RE);
      const spaced = search(_SPACED_COLON_RE, m[0]);
      if (!spaced && parts.length === 2 && parts[1].length === 2 &&
          /^\d+$/.test(parts[0]) && parseInt(parts[0], 10) <= 23 &&
          parseInt(parts[1], 10) <= 59) {
        return m[0]; // a time (10:30), handled later
      }
      if (!spaced && parts.length === 3 &&
          parts.slice(1).every(p => p.length === 2)) {
        return m[0]; // time with seconds (10:30:45)
      }
      return ratioWords(parts);
    };
    text = sub(_RATIO_RE, m =>
      !search(_RATIO_TAIL_RE, m[0]) ? ratio(m)
        : ratioWords(sub(_RATIO_TAIL_SUB_RE, "", m[0])
            .split(_COLON_SPLIT_RE)), text);
  }
  if (text.includes("=")) { // equations first: 5-3=2 is subtraction
    text = sub(_EQUATION_RE, m =>
      _signedWords(m[1], m[2]) + " " + OPS_MAP.get(m[3]) + " " +
      _signedWords(m[4], m[5]) + " برابر " + _signedWords(m[6], m[7]), text);
  }
  if (hasDash && hasDigit) {
    text = sub(_RANGE_RE, m => {
      const sep = m.groups.sep, s2 = m.groups.s2;
      const sepStrip = pyStrip(sep);
      if ((sepStrip === "-" || sepStrip === "−") &&
          WS_START_RE.test(sep) && WS_END_RE.test(sep)) {
        return m[0]; // spaced hyphen = minus, handled below
      }
      if (s2 && (sepStrip === "-" || sepStrip === "−")) return m[0];
      const suffix = (m.groups.suffix || m.groups.u1 || "").toLowerCase();
      const prefix = (m.groups.prefix || "").toLowerCase();
      let tail;
      if (UNIT_WORDS_MAP.has(suffix)) tail = " " + UNIT_WORDS_MAP.get(suffix);
      else if (suffix === "%") tail = " فیصد";
      else if (suffix.startsWith("°")) {
        tail = suffix.endsWith("c") ? " ڈگری سینٹی گریڈ" : " ڈگری فارن ہائیٹ";
      } else if (["rs", "rs.", "pkr", "rupee", "rupees"].includes(suffix) ||
                 ["rs", "rs.", "pkr", "₨"].includes(prefix)) tail = " روپے";
      else if (["dollar", "dollars"].includes(suffix) ||
               ["$", "usd"].includes(prefix)) tail = " ڈالر";
      else tail = "";
      return _signedWords(m.groups.s1, m.groups.a) + " سے " +
        _signedWords(s2, m.groups.b) + tail;
    }, text);
  }
  if (["<", ">", "≤", "≥", "≠"].some(c => text.includes(c))) {
    text = sub(_CMP_RE, m =>
      _signedWords(m[1], m[2]) + " " + _signedWords(m[4], m[5]) + " سے " +
      CMP_MAP.get(m[3]) + " ہے", text);
  }
  const binary = m =>
    _signedWords(m[1], m[2]) + " " + OPS_MAP.get(m[3]) + " " +
    _signedWords(m[4], m[5]);
  if (["+", "×", "÷", "*"].some(c => text.includes(c))) {
    text = sub(_BINARY_RE, binary, text);
  }
  if (text.includes("-") || text.includes("−")) {
    text = sub(_BINARY_MINUS_RE, binary, text);
  }
  if (text.includes("±")) {
    text = sub(_PLUSMINUS_RE, m =>
      "جمع منفی " + _signedWords(m[1], m[2]), text);
  }
  if (text.includes("∓")) {
    text = sub(_MINUSPLUS_RE, m =>
      "منفی جمع " + _signedWords(m[1], m[2]), text);
  }
  if (text.includes("-")) {
    text = sub(_UNARY_MINUS_RE, m => "منفی " + _decimalWords(m[1]), text);
  }
  if (text.includes("+")) {
    text = sub(_UNARY_PLUS_RE, m => "مثبت " + _decimalWords(m[1]), text);
  }
  for (const [sym, word] of LEFTOVER_SYMBOLS) {
    if (text.includes(sym)) text = rep(text, sym, " " + word + " ");
  }
  if (text.includes("  ") || text.includes("\t")) {
    text = sub(_SPACE_COLLAPSE_RE, " ", text);
  }
  return text;
}

const _URDU_DIGIT_MAP = new Map([..."۰۱۲۳۴۵۶۷۸۹"].map((c, i) => [c, String(i)]));
function _expressions(text) {
  if (search(_URDU_DIGIT_RE, text)) {
    text = [...text].map(c => _URDU_DIGIT_MAP.get(c) || c).join("");
  }
  text = _spoken(text);
  const hasDigit = search(_DIGIT_RE, text);
  if (hasDigit && cpLen(text) >= 21) {
    // Absurd digit runs digit-spell up front (backtracking / int limits).
    text = sub(_HUGE_DIGITS_RE, m => _digitsWords(m[0]) + " ", text);
    if (text.includes(",")) {
      text = sub(_HUGE_GROUPED_RE, m => _digitsWords(m[0]) + " ", text);
    }
  }
  text = _rangesMath(text);
  let low = hasDigit ? text.toLowerCase() : "";
  if (hasDigit) {
    if (low.includes("rs") || low.includes("pkr") ||
        low.includes("rupee") || text.includes("₨")) {
      text = sub(_RS_CURRENCY_RE, m =>
        _money(m.slice(1).find(g => g), ["روپیہ", "روپے"], "پیسے"), text);
    }
    if (text.includes("$") || low.includes("usd") || low.includes("dollar")) {
      text = sub(_DOLLAR_CURRENCY_RE, m =>
        _money(m.slice(1).find(g => g), ["ڈالر", "ڈالر"], "سینٹ"), text);
    }
    if (text.includes("%") || text.includes("٪")) {
      text = sub(_PERCENT_RE, m => _decimalWords(m[1]) + " فیصد", text);
    }
  }
  text = _fractions(text);
  text = _measurements(text);
  if (search(_DIGIT_RE, text)) {
    if (text.includes("-") || text.includes("/")) {
      text = sub(_ISO_DATE_RE, m => {
        const y = parseInt(m[1], 10), mo = parseInt(m[2], 10),
          d = parseInt(m[3], 10);
        return mo >= 1 && mo <= 12 && d >= 1 && d <= 31
          ? _numWords(d) + " " + MONTH_NAMES[mo - 1] + " " + _numWords(y)
          : m[0];
      }, text);
      text = sub(_DMY_DATE_RE, m => { // Pakistan day-first
        const d = parseInt(m[1], 10), mo = parseInt(m[2], 10),
          y = parseInt(m[3], 10);
        return mo >= 1 && mo <= 12 && d >= 1 && d <= 31
          ? _numWords(d) + " " + MONTH_NAMES[mo - 1] + " " + _numWords(y)
          : m[0];
      }, text);
    }
    if (search(_ASCII_LETTER_RE, text)) {
      if (!low) low = text.toLowerCase();
      if (MONTHS.some(([mn]) => low.includes(mn))) {
        text = sub(_DATE1_RE, m =>
          _dateWords(parseInt(m[1], 10), m[2],
            m[3] ? parseInt(m[3], 10) : null), text);
        text = sub(_DATE2_RE, m =>
          _dateWords(parseInt(m[2], 10), m[1],
            m[3] ? parseInt(m[3], 10) : null), text);
      }
      if (["st", "nd", "rd", "th"].some(s => low.includes(s))) {
        text = sub(_ORDINAL_RE, m => {
          const digits = rep(m[1], ",", "");
          return digits.length > 15 ? _digitsWords(digits)
            : _ordinalWords(parseInt(digits, 10));
        }, text);
      }
    }
    if (text.includes(":")) {
      text = sub(_TIME_RE, m => {
        const h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
        return h <= 23 && mi <= 59 ? _timeWords(h, mi, m[3]) : m[0];
      }, text);
    }
  }
  return text;
}

const _SO_RE = /\p{So}/u;
function _stripMarkup(text) {
  if (text.includes("```")) {
    text = sub(_FENCED_RE, " (کوڈ) ", text);
    text = sub(_FENCED_OPEN_RE, " (کوڈ) ", text);
  }
  if (text.includes("[")) {
    text = sub(_IMAGE_RE, m => m[1], text);
    text = sub(_LINK_RE, m => m[1], text);
  }
  if (text.includes("`")) text = sub(_INLINE_CODE_RE, m => m[1], text);
  if (text.includes("<")) {
    text = sub(_BR_RE, "\n", text);
    text = sub(_HTML_TAG_RE, "", text);
  }
  if (text.includes("-")) text = sub(_TABLE_SEP_RE, "", text);
  if (text.includes("|")) text = rep(text, "|", " ");
  if (text.includes("#")) text = sub(_HEADING_RE, "", text);
  if (text.includes(">")) text = sub(_BLOCKQUOTE_RE, "", text);
  if (["-", "*", "+", "•"].some(c => text.includes(c))) {
    text = sub(_BULLET_RE, "", text);
  }
  if (text.includes("---") || text.includes("***") || text.includes("___")) {
    text = sub(_HR_RE, "", text);
  }
  if (text.includes("**")) text = sub(_BOLD_STAR_RE, m => m[1], text);
  if (text.includes("__")) text = sub(_BOLD_UNDER_RE, m => m[1], text);
  if (text.includes("~~")) text = sub(_STRIKE_RE, m => m[1], text);
  if (text.includes("*")) text = sub(_ITALIC_STAR_RE, m => m[1], text);
  if (text.includes("_")) text = sub(_ITALIC_UNDER_RE, m => m[1], text);
  if (["->", "→", "=>", "⇒"].some(c => text.includes(c))) {
    text = sub(_ARROW_RE, "، ", text); // arrows read as a pause
  }
  if (search(_EMOJI_DETECT_RE, text)) {
    text = [...text].filter(c => {
      const cp = c.codePointAt(0);
      return (!_SO_RE.test(c) || c === "°") &&
        !(cp >= 0x1F3FB && cp <= 0x1F3FF) && // skin tones
        cp !== 0xFE0F && cp !== 0x20E3;      // VS16, keycap
    }).join("");
  }
  if ([":", ";", "=", "<", "8", "x", "X"].some(c => text.includes(c))) {
    text = sub(_EMOTICON_RE, " ", text);
  }
  if (text.includes("\u200d")) text = sub(_ZWJ_RE, "", text);
  if (text.includes("\n")) {
    text = sub(_NEWLINE_PAUSE_RE, "۔ ", text);
    text = sub(_NEWLINE_RE, " ", text);
  }
  if (text.includes("  ") || text.includes("\t")) {
    text = sub(_SPACE_COLLAPSE_RE, " ", text);
  }
  return pyStrip(text);
}

function _cleanupUnknown(text) {
  if ([...text].every(c => SYM_SET.has(c))) {
    if (text.includes("  ") || text.includes("\t")) {
      text = sub(_SPACE_COLLAPSE_RE, " ", text);
    }
    return pyStrip(text);
  }
  for (const [sym, word] of SYMBOL_WORDS) {
    if (text.includes(sym)) text = rep(text, sym, word);
  }
  const out = [];
  for (const ch of text) {
    if (SYM2ID.has(ch)) { out.push(ch); continue; }
    const kept = [...ch.normalize("NFKD")]
      .map(c => VARIANTS_MAP.get(c) || c)
      .filter(c => SYM2ID.has(c));
    out.push(kept.length ? kept.join("") : " ");
  }
  return pyStrip(sub(_SPACE_COLLAPSE_RE, " ", out.join("")));
}

function normalize(text) {
  text = convertNdDigits(text.normalize("NFC"));
  text = _stripMarkup(text);
  for (const k of new Set([...text].filter(c => VARIANTS_MAP.has(c)))) {
    text = rep(text, k, VARIANTS_MAP.get(k));
  }
  text = _expressions(text);
  for (const [pat, k, v] of _TECH_RES) {
    if (text.includes(k)) text = sub(pat, v, text);
  }
  text = _romanToUrdu(text);
  text = _spellNumbers(text);
  text = rep(rep(rep(text, ",", "،"), "?", "؟"), ";", "؛");
  if (text.includes("/")) text = rep(text, "/", " سلیش ");
  for (const [pat, k, v] of _HINT_RES) {
    if (text.includes(k)) text = sub(pat, v, text);
  }
  return _cleanupUnknown(text);
}
function encode(text) {
  return [...normalize(text)].map(c => SYM2ID.has(c) ? SYM2ID.get(c) : 1);
}

const _ABBREV_END_SET = new Set(ABBREV_END);
function splitSentences(text) {
  const sentences = [];
  for (const paraRaw of text.split(_SENT_SPLIT_RE)) {
    const para = pyStrip(sub(_WS_RUN_RE, " ", paraRaw));
    const chars = [...para]; // code points, like Python indexing
    let start = 0, i = 0;
    const n = chars.length;
    while (i < n) {
      const ch = chars[i];
      let end = null;
      if (ch === "." && chars.slice(i, i + 3).join("") === "...") {
        end = i + 3; // ellipsis is one terminator
      } else if (ch === "…") {
        end = i + 1;
      } else if (SENT_END.includes(ch)) {
        if (ch === ".") {
          let j = i - 1;
          while (j >= 0 && /^[A-Za-z]$/.test(chars[j])) j--;
          const prev = chars.slice(j + 1, i).join("");
          if (prev && (prev.length === 1 ||
              _ABBREV_END_SET.has(prev.toLowerCase()))) {
            i++;
            continue; // initial / abbreviation, not a sentence end
          }
          if (i > 0 && i < n - 1 && DIGIT_RE.test(chars[i - 1]) &&
              DIGIT_RE.test(chars[i + 1])) {
            i++;
            continue; // decimal point
          }
        }
        end = i + 1;
        while (end < n && "؟?!".includes(chars[end])) end++;
      }
      if (end === null) { i++; continue; }
      while (end < n && CLOSERS.includes(chars[end])) end++;
      if ("۔؟؛".includes(ch) || end >= n || chars[end] === " ") {
        sentences.push(pyStrip(chars.slice(start, end).join("")));
        start = end;
        while (start < n && chars[start] === " ") start++;
        i = start;
      } else {
        i = end;
      }
    }
    const tail = pyStrip(chars.slice(start).join(""));
    if (tail) sentences.push(tail);
  }
  return sentences.filter(Boolean);
}
function _hardSplit(unit, maxChars) {
  if (cpLen(unit) <= maxChars) return [unit];
  const clauses = unit.split(_CLAUSE_SPLIT_RE)
    .map(c => pyStrip(c)).filter(Boolean);
  const pieces = [];
  for (const clause of clauses) {
    if (cpLen(clause) <= maxChars) { pieces.push(clause); continue; }
    for (const word of pySplit(clause)) {
      if (cpLen(word) <= maxChars) pieces.push(word);
      else {
        const wc = [...word];
        for (let j = 0; j < wc.length; j += maxChars) {
          pieces.push(wc.slice(j, j + maxChars).join(""));
        }
      }
    }
  }
  return pieces;
}
function splitChunks(text, maxChars) {
  if (maxChars === undefined) maxChars = 180;
  if (maxChars < 1) throw new Error("max_chars must be at least 1");
  const units = [];
  for (const sentence of splitSentences(normalize(text))) {
    units.push(..._hardSplit(sentence, maxChars));
  }
  const chunks = [];
  let current = "";
  for (const unit of units) {
    if (!current) current = unit;
    else if (cpLen(current) + 1 + cpLen(unit) <= maxChars) {
      current += " " + unit;
    } else {
      chunks.push(current);
      current = unit;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const api = {
  normalize, encode, splitSentences, splitChunks,
  split_sentences: splitSentences, split_chunks: splitChunks, SYMBOLS,
};
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof globalThis !== "undefined") globalThis.UrduFrontend = api;
