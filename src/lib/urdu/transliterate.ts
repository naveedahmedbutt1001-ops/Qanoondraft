/**
 * Roman (English-letter) Urdu → Urdu script, for names, places and addresses
 * typed in English that must appear in Urdu documents ("Umar Baig" → "عمر بیگ").
 *
 *   1. A dictionary of common Pakistani given names, family names/castes,
 *      titles, cities/districts and address words (spelling variants included).
 *   2. Phonetic rules for anything not in the dictionary.
 *   3. Digits, CNICs, phone numbers, e-mails and codes are left exactly as typed.
 *
 * It is a best guess: the form shows every conversion so the user can correct it.
 * Pure TypeScript, no dependencies (runs in the browser and on the server).
 */

// ---------------------------------------------------------------- dictionary
// "variant1/variant2": "اردو"
const RAW: Record<string, string> = {
  // --- given names (male)
  "muhammad/mohammad/muhammed/mohammed/mohamed/muhamad/mohd/md/m": "محمد",
  "ahmed/ahmad": "احمد", "ali": "علی", "umar/omar/umer": "عمر", "usman/osman/usmaan": "عثمان", "abu": "ابو", "bakar/bakr": "بکر",
  "hassan/hasan": "حسن", "hussain/husain/hussein/hussnain/husnain": "حسین", "bilal": "بلال", "imran": "عمران", "kamran": "کامران",
  "zeeshan/zishan": "ذیشان", "asad": "اسد", "asif/aasif": "آصف", "arif/aarif": "عارف", "tariq/tarik": "طارق", "khalid": "خالد",
  "zahid": "زاہد", "shahid": "شاہد", "sajid": "ساجد", "majid/majeed": "مجید", "rashid/rasheed": "رشید", "waseem/wasim": "وسیم",
  "naeem/naim": "نعیم", "saleem/salim": "سلیم", "kareem/karim": "کریم", "raheem/rahim": "رحیم", "nadeem/nadim": "ندیم",
  "faisal/faysal": "فیصل", "farhan": "فرحان", "adnan": "عدنان", "irfan": "عرفان", "rizwan": "رضوان", "noman/nauman/numan": "نعمان",
  "sohail/suhail": "سہیل", "junaid": "جنید", "fahad/fahd": "فہد", "hamza/hamzah": "حمزہ", "saad/sad": "سعد", "talha": "طلحہ",
  "zain/zayn": "زین", "haider/hyder/haidar": "حیدر", "abbas": "عباس", "raza": "رضا", "mujtaba": "مجتبیٰ", "mustafa/mustufa": "مصطفیٰ",
  "murtaza/murtuza": "مرتضیٰ", "yasir/yaser/yasser": "یاسر", "amir/aamir/aamer": "عامر", "amjad": "امجد", "javed/javaid/javeed": "جاوید",
  "pervez/parvez/parvaiz/pervaiz": "پرویز", "nawaz": "نواز", "shahbaz": "شہباز", "sharif/shareef": "شریف", "iqbal": "اقبال",
  "akbar": "اکبر", "akram": "اکرم", "aslam": "اسلم", "anwar/anwer": "انور", "azhar": "اظہر", "babar/babur": "بابر",
  "danish": "دانش", "ahsan": "احسن", "ehsan/ihsan": "احسان", "ijaz/ejaz/aijaz": "اعجاز", "ishaq/ishaque": "اسحاق",
  "ismail/ismaeel": "اسماعیل", "ibrahim/ibraheem": "ابراہیم", "yousaf/yusuf/yousuf/yousef": "یوسف", "younas/younis/yunus/younus": "یونس",
  "yaqoob/yaqub/yaqoub": "یعقوب", "idrees/idris": "ادریس", "ilyas": "الیاس", "zafar": "ظفر", "zubair": "زبیر", "tahir": "طاہر",
  "tanveer/tanvir": "تنویر", "tauseef/tauseeq": "توصیف", "tauqeer/touqeer": "توقیر", "waqas": "وقاص", "waqar": "وقار", "wajid": "واجد",
  "nasir": "ناصر", "naveed/navid": "نوید", "owais/awais/uwais": "اویس", "qasim/kasim": "قاسم", "qaiser/qaisar/qaisir": "قیصر",
  "rafiq/rafique/rafeeq": "رفیق", "rehman/rahman/rehmaan": "رحمان", "abdullah": "عبداللہ", "allah": "اللہ", "ullah": "اللہ",
  "rafi": "رفیع", "shafiq/shafique": "شفیق", "siddique/siddiq/sadiq": "صدیق", "farooq/farooque/faruq": "فاروق",
  "mahmood/mehmood/mahmud": "محمود", "masood/masud/masoud": "مسعود", "maqsood": "مقصود", "mansoor/mansur": "منصور", "manzoor": "منظور",
  "mubarak": "مبارک", "mukhtar": "مختار", "munir/muneer": "منیر", "mushtaq": "مشتاق", "nazir/nazeer": "نذیر", "bashir/basheer": "بشیر",
  "nisar": "نثار", "sabir": "صابر", "saeed/saed": "سعید", "sami/sammi": "سمیع", "shakeel/shakil": "شکیل", "shafqat": "شفقت",
  "shoaib": "شعیب", "sufyan/sufiyan": "سفیان", "taimur/taimoor/timur": "تیمور", "usama/osama": "اسامہ", "zia": "ضیاء",
  "zulfiqar/zulfikar": "ذوالفقار", "ghulam": "غلام", "noor/nur": "نور", "din/deen/uddin": "دین", "jamal": "جمال", "kamal": "کمال",
  "jalal": "جلال", "hameed/hamid": "حمید", "waheed/wahid": "وحید", "khurram": "خرم", "khurshid/khursheed": "خورشید", "mohsin/muhsin": "محسن",
  "moin/moeen": "معین", "obaid/ubaid": "عبید", "sarfraz/sarfaraz": "سرفراز", "shehzad/shahzad": "شہزاد", "shiraz": "شیراز",
  "aftab": "آفتاب", "mehtab/mahtab": "مہتاب", "riaz/riyaz": "ریاض", "fiaz/fayyaz": "فیاض", "ayaz": "ایاز", "niaz": "نیاز",
  "ejaz": "اعجاز", "fazal/fazl": "فضل", "karam": "کرم", "elahi/ilahi": "الٰہی", "bakhsh/baksh/bux": "بخش", "khuda": "خدا",
  "habib/habeeb": "حبیب", "latif/lateef": "لطیف", "azeem/azim": "عظیم", "aziz/azeez": "عزیز", "hafeez": "حفیظ",
  "jameel/jamil": "جمیل", "aqeel/aqil": "عقیل", "adil/aadil": "عادل", "afzal": "افضل", "ashraf": "اشرف", "asghar": "اصغر",
  "azam/aazam": "اعظم", "ehtisham": "احتشام", "faheem/fahim": "فہیم", "haroon/harun": "ہارون", "hammad": "حماد", "hashim": "ہاشم",
  "jahangir": "جہانگیر", "mazhar": "مظہر", "moazzam": "معظم", "musa/moosa": "موسیٰ", "nabeel/nabil": "نبیل", "qadeer/qadir": "قدیر",
  "rauf/raoof": "رؤف", "sultan": "سلطان", "sikandar": "سکندر", "subhan": "سبحان", "uzair": "عزیر", "zohaib": "زوہیب", "zakir": "ذاکر",
  "arslan": "ارسلان", "arsalan": "ارسلان", "ayan": "ایان", "rayan/rayyan": "ریان", "huzaifa/hudhaifa": "حذیفہ", "abdur": "عبدال", "abdul": "عبدال",
  // --- given names (female)
  "fatima/fatimah/fatma": "فاطمہ", "ayesha/aisha/aysha": "عائشہ", "khadija/khadijah": "خدیجہ", "zainab/zaynab": "زینب",
  "maryam/mariam/mariyam": "مریم", "sana": "ثنا", "hina": "حنا", "amna/aamna/amina/aamina": "آمنہ", "sadia/saadia": "سعدیہ",
  "saima": "صائمہ", "nadia/naadia": "نادیہ", "rabia/rabiya": "رابعہ", "asma/asmaa": "اسماء", "bushra": "بشریٰ", "farah": "فرح",
  "iqra": "اقرا", "kiran": "کرن", "nazia": "نازیہ", "shazia": "شازیہ", "samina/sameena": "ثمینہ", "rubina/robina": "روبینہ",
  "parveen/perveen/parvin": "پروین", "naseem/nasim": "نسیم", "shabana": "شبانہ", "tahira": "طاہرہ", "uzma": "عظمیٰ", "zara/zahra": "زہرا",
  "sidra": "سدرہ", "mehwish/mahwish": "مہوش", "bibi": "بی بی", "begum/begam": "بیگم", "khatoon/khatun": "خاتون", "sumaira/sumera": "سمیرا",
  "nasreen/nasrin": "نسرین", "razia": "رضیہ", "sughra": "صغریٰ", "kulsoom/kalsoom/kulsum": "کلثوم", "anam": "انعم", "aleena/alina": "علینہ",
  "mahnoor": "ماہ نور", "hira": "حرا", "areeba": "اریبہ", "laiba": "لائبہ", "javeria/javeriya": "جویریہ", "saba": "صبا", "rida": "ردا",
  "ambreen": "عنبرین", "fozia/fouzia/fauzia": "فوزیہ", "ghazala": "غزالہ", "irum/iram": "ارم", "mehreen": "مہرین", "nida": "ندا",
  "qurat/qurrat": "قرۃ", "ul/al/ud/un": "ال", "ain/aain": "العین", "rukhsana": "رخسانہ", "shaista": "شائستہ", "tasneem": "تسنیم",
  // --- family names, castes, tribes, titles
  "khan": "خان", "baig/beg/baigh": "بیگ", "malik": "ملک", "chaudhry/chaudhary/choudhry/chaudhri/ch": "چوہدری", "butt/bhat": "بٹ",
  "qureshi/qureishi": "قریشی", "siddiqui/siddiqi/siddiquee": "صدیقی", "sheikh/shaikh/shaykh": "شیخ", "syed/sayed/sayyed/sayyid/sayyad": "سید",
  "shah": "شاہ", "bukhari": "بخاری", "gilani/gillani/geelani": "گیلانی", "awan": "اعوان", "rajput": "راجپوت", "jatt/jat": "جٹ",
  "arain/araeen": "آرائیں", "mughal": "مغل", "mirza": "مرزا", "janjua": "جنجوعہ", "abbasi": "عباسی", "hashmi": "ہاشمی", "naqvi": "نقوی",
  "rizvi": "رضوی", "zaidi": "زیدی", "jafri/jafari/jafferi": "جعفری", "kazmi": "کاظمی", "ansari": "انصاری", "farooqi/farooqui": "فاروقی",
  "usmani/osmani": "عثمانی", "khattak": "خٹک", "yousafzai/yusufzai": "یوسفزئی", "afridi": "آفریدی", "durrani": "درانی", "niazi": "نیازی",
  "khokhar": "کھوکھر", "bhatti": "بھٹی", "gondal": "گوندل", "cheema": "چیمہ", "bajwa": "باجوہ", "warraich/waraich": "وڑائچ",
  "sandhu": "سندھو", "gill": "گل", "dogar": "ڈوگر", "tarar": "تارڑ", "virk": "ورک", "ghuman": "گھمن", "minhas": "منہاس",
  "kiyani/kayani/kiani": "کیانی", "satti": "ستی", "raja": "راجہ", "rana": "رانا", "mian": "میاں", "hafiz": "حافظ", "haji": "حاجی",
  "memon": "میمن", "baloch": "بلوچ", "bugti": "بگٹی", "marri/murree": "مری", "mengal": "مینگل", "jamali": "جمالی", "soomro": "سومرو",
  "bhutto": "بھٹو", "zardari": "زرداری", "leghari": "لغاری", "mazari": "مزاری", "khoso": "کھوسو", "talpur": "ٹالپر", "junejo": "جونیجو",
  "qazi/qazee": "قاضی", "pirzada": "پیرزادہ", "makhdoom": "مخدوم", "lodhi/lodi": "لودھی", "tiwana": "ٹوانہ", "noon": "نون",
  "dar": "ڈار", "mir": "میر", "kashmiri": "کشمیری", "rathore": "راٹھور", "chishti": "چشتی", "alvi": "علوی", "jilani": "جیلانی",
  "shirazi": "شیرازی", "abidi": "عابدی", "kakar": "کاکڑ", "achakzai": "اچکزئی", "tareen/tarin": "ترین", "swati": "سواتی",
  "mohmand": "مہمند", "wazir": "وزیر", "mahsud/mehsud": "محسود", "bangash": "بنگش", "orakzai": "اورکزئی", "khalil": "خلیل",
  "advocate": "ایڈووکیٹ", "dr": "ڈاکٹر", "doctor": "ڈاکٹر", "engr/engineer": "انجینئر", "prof/professor": "پروفیسر",
  "late/marhoom": "مرحوم", "marhooma": "مرحومہ",
  // --- country, provinces, cities, districts
  "pakistan": "پاکستان", "punjab": "پنجاب", "sindh/sind": "سندھ", "balochistan/baluchistan": "بلوچستان", "khyber": "خیبر",
  "pakhtunkhwa/pakhtoonkhwa": "پختونخوا", "kpk": "کے پی کے", "azad": "آزاد", "jammu": "جموں", "kashmir": "کشمیر", "gilgit": "گلگت",
  "baltistan": "بلتستان", "islamabad": "اسلام آباد", "lahore": "لاہور", "karachi": "کراچی", "rawalpindi/pindi": "راولپنڈی",
  "faisalabad": "فیصل آباد", "multan": "ملتان", "peshawar": "پشاور", "quetta": "کوئٹہ", "hyderabad": "حیدرآباد",
  "gujranwala": "گوجرانوالہ", "sialkot": "سیالکوٹ", "sargodha": "سرگودھا", "bahawalpur": "بہاولپور", "sukkur": "سکھر",
  "larkana": "لاڑکانہ", "sheikhupura": "شیخوپورہ", "jhelum": "جہلم", "gujrat": "گجرات", "sahiwal": "ساہیوال", "okara": "اوکاڑہ",
  "kasur": "قصور", "chakwal": "چکوال", "attock": "اٹک", "mianwali": "میانوالی", "bhakkar": "بھکر", "khushab": "خوشاب", "jhang": "جھنگ",
  "toba": "ٹوبہ", "tek": "ٹیک", "singh": "سنگھ", "chiniot": "چنیوٹ", "hafizabad": "حافظ آباد", "mandi": "منڈی", "bahauddin/bahaudin": "بہاؤالدین",
  "narowal": "نارووال", "vehari": "وہاڑی", "khanewal": "خانیوال", "lodhran": "لودھراں", "muzaffargarh": "مظفرگڑھ", "layyah": "لیہ",
  "dera": "ڈیرہ", "ghazi": "غازی", "rajanpur": "راجن پور", "bahawalnagar": "بہاولنگر", "pakpattan": "پاکپتن", "nankana": "ننکانہ",
  "sahib": "صاحب", "mardan": "مردان", "swat": "سوات", "abbottabad/abbotabad": "ایبٹ آباد", "mansehra": "مانسہرہ", "kohat": "کوہاٹ",
  "bannu": "بنوں", "nowshera": "نوشہرہ", "charsadda": "چارسدہ", "swabi": "صوابی", "haripur": "ہری پور", "muzaffarabad": "مظفرآباد",
  "mirpur": "میرپور", "skardu": "سکردو", "gwadar": "گوادر", "turbat": "تربت", "nawabshah": "نوابشاہ", "mirpurkhas": "میرپورخاص",
  "thatta": "ٹھٹھہ", "jacobabad": "جیکب آباد", "shikarpur": "شکارپور", "khairpur": "خیرپور", "dadu": "دادو", "badin": "بدین",
  "kala": "کالا", "gujran": "گجراں", "sohawa": "سوہاوہ", "dina": "دینہ", "pind": "پنڈ", "dadan": "دادن", "rohtas": "روہتاس",
  "taxila": "ٹیکسلا", "wah": "واہ", "gujar": "گوجر", "kharian": "کھاریاں", "lalamusa": "لالہ موسیٰ", "wazirabad": "وزیرآباد",
  "kamoke": "کاموکی", "daska": "ڈسکہ", "sambrial": "سمبڑیال", "pasrur": "پسرور", "murid/mureed": "مرید", "kot": "کوٹ", "addu": "ادو",
  "ahmadpur": "احمدپور", "sadiqabad": "صادق آباد", "jaranwala": "جڑانوالہ", "samundri": "سمندری", "tandlianwala": "تاندلیانوالہ",
  "gojra": "گوجرہ", "kamalia": "کمالیہ", "arifwala": "عارف والا", "burewala": "بورےوالا", "depalpur/dipalpur": "دیپالپور",
  "raiwind": "رائیونڈ", "muridke": "مریدکے", "talagang": "تلہ گنگ", "fateh": "فتح", "jang": "جنگ", "hassanabdal": "حسن ابدال",
  "landhi": "لانڈھی", "korangi": "کورنگی", "malir": "ملیر", "clifton": "کلفٹن", "saddar/sadar": "صدر", "gulshan": "گلشن", "nazimabad": "ناظم آباد", "johar": "جوہر", "gulberg": "گلبرگ", "johar_town": "جوہر ٹاؤن", "defence/defense": "ڈیفنس",
  "dha": "ڈی ایچ اے", "bahria": "بحریہ", "askari": "عسکری", "cantt/cantonment": "کینٹ", "satellite": "سیٹلائٹ", "faisal": "فیصل",
  // --- address words
  "house/home": "مکان", "h": "مکان", "street/st": "گلی", "gali": "گلی", "road/rd": "روڈ", "mohalla/mohallah/muhalla/mohala": "محلہ",
  "colony": "کالونی", "block/blk": "بلاک", "sector": "سیکٹر", "phase": "فیز", "town": "ٹاؤن", "village/vill/vlg/mauza/moza": "موضع",
  "tehsil/teh/tahsil": "تحصیل", "district/distt/dist/zila/zilla": "ضلع", "division": "ڈویژن", "city": "شہر", "post": "ڈاک", "office": "دفتر",
  "po": "ڈاکخانہ", "dakhana/dakkhana/dakkhana": "ڈاکخانہ", "chak/chack": "چک", "no/number/num/nmbr": "نمبر", "near/nr": "نزد",
  "opposite/opp": "بالمقابل", "behind": "عقب", "chowk": "چوک", "bazar/bazaar": "بازار", "market/mkt": "مارکیٹ", "plaza": "پلازہ",
  "building/bldg": "بلڈنگ", "floor": "منزل", "flat": "فلیٹ", "apartment/apt": "اپارٹمنٹ", "plot": "پلاٹ", "khasra": "خسرہ",
  "khewat": "کھیوٹ", "khatooni": "کھتونی", "marla": "مرلہ", "kanal": "کنال", "acre": "ایکڑ", "society": "سوسائٹی", "housing": "ہاؤسنگ",
  "scheme": "اسکیم", "main": "مین", "lane": "لین", "avenue": "ایونیو", "boulevard": "بلیوارڈ", "model": "ماڈل", "new": "نیو", "old": "پرانا",
  "garden": "گارڈن", "park": "پارک", "valley": "ویلی", "enclave": "انکلیو", "residency": "ریزیڈنسی", "estate": "اسٹیٹ", "heights": "ہائٹس",
  "union": "یونین", "council": "کونسل", "uc": "یونین کونسل", "ward": "وارڈ", "mouza": "موضع", "kalan": "کلاں", "khurd": "خورد",
  "sharif": "شریف", "pur": "پور", "abad": "آباد", "nagar": "نگر", "wala/wali": "والا", "gharbi": "غربی", "sharqi": "شرقی",
  "east": "ایسٹ", "west": "ویسٹ", "north": "نارتھ", "south": "ساؤتھ", "masjid/mosque": "مسجد", "school": "اسکول", "hospital": "ہسپتال",
  "bank": "بینک", "company": "کمپنی", "pvt/private": "پرائیویٹ", "ltd/limited": "لمیٹڈ", "traders": "ٹریڈرز", "enterprises": "انٹرپرائزز",
  "industries": "انڈسٹریز", "and": "اور", "of": "", "the": "",
  // --- relationships and everyday words people type in short answers
  "brother": "بھائی", "sister": "بہن", "son": "بیٹا", "daughter": "بیٹی", "father": "والد", "mother": "والدہ", "wife": "اہلیہ",
  "husband": "شوہر", "friend": "دوست", "uncle": "چچا", "aunt": "خالہ", "nephew": "بھتیجا", "niece": "بھتیجی", "cousin": "کزن",
  "grandfather": "دادا", "grandmother": "دادی", "grandson": "پوتا", "granddaughter": "پوتی", "relative": "رشتہ دار",
  "colleague": "ساتھی", "partner": "شراکت دار", "business": "کاروباری", "self": "خود", "employee": "ملازم", "tenant": "کرایہ دار",
  "landlord": "مالک مکان", "owner": "مالک", "agent": "ایجنٹ", "lawyer": "وکیل", "elder": "بڑا", "younger": "چھوٹا", "real": "حقیقی",
  // --- more common names
  "akmal": "اکمل", "sarwar": "سرور", "arshad": "ارشد", "danyal/daniyal/daniyal": "دانیال", "anjum": "انجم", "shahzaib/shahzeb": "شاہزیب",
  "ghumman": "گھمن", "islam": "اسلام", "nasrullah": "نصراللہ", "saifullah": "سیف اللہ", "atta/ata": "عطا", "inam/inaam": "انعام",
  "ikram": "اکرام", "irshad": "ارشاد", "mumtaz": "ممتاز", "muneeb": "منیب", "mudassar/mudassir": "مدثر", "muzammil": "مزمل",
  "qamar": "قمر", "rehan/rehaan/raihan/rayhan": "ریحان", "sadaqat": "صداقت", "safdar": "صفدر", "sajjad": "سجاد", "shaukat": "شوکت",
  "talat": "طلعت", "tufail": "طفیل", "umair": "عمیر", "wasif": "واصف", "yasin/yaseen": "یاسین", "zaheer/zahir": "ظہیر", "zahoor": "ظہور",
  "nauman": "نعمان", "azam": "اعظم", "ameer": "امیر", "anees/anis": "انیس", "asim/aasim": "عاصم", "atif/aatif": "عاطف", "awais": "اویس",
  "fakhar/fakhr": "فخر", "fawad/fuad": "فواد", "ghafoor": "غفور", "ghani": "غنی", "gulzar": "گلزار", "hanif/haneef": "حنیف",
  "ijaz": "اعجاز", "kashif": "کاشف", "liaqat/liaquat": "لیاقت", "nadir": "نادر", "nasar": "نصر", "rashed": "راشد",
  "shabbir/shabir": "شبیر", "shamim/shameem": "شمیم", "tabassum": "تبسم", "tanzeel": "تنزیل", "wali": "ولی",
};

/** Place-name endings, written as in Urdu (Islampura → اسلام پورہ). */
const SUFFIXES: [string, string][] = [
  ["pura", " پورہ"], ["abad", " آباد"], ["nagar", "نگر"], ["ganj", "گنج"], ["garh", "گڑھ"], ["wala", " والا"], ["wali", " والی"], ["pur", " پور"],
];

/** Abbreviations whose trailing full stop is dropped in Urdu ("No." → "نمبر"). */
const ABBR = new Set(["no", "st", "distt", "dist", "teh", "rd", "h", "vill", "opp", "nr", "bldg", "blk", "mkt", "apt", "po", "dr", "engr", "prof", "ch", "m", "md", "mohd"]);
const ROMAN = /^(i{1,3}|iv|v|vi{0,3}|ix|x)$/i;

const DICT = new Map<string, string>();
for (const [keys, ur] of Object.entries(RAW)) for (const k of keys.split("/")) if (!DICT.has(k)) DICT.set(k, ur);

/** Words that join onto the next word in Urdu (Abdul Rehman → عبدالرحمان). */
const JOIN_NEXT = new Set(["abdul", "abdur", "ul", "al", "ud", "un"]);

// ---------------------------------------------------------------- phonetic rules
const VOWELS = "aeiou";
const isV = (c: string) => VOWELS.includes(c);

/** Best-effort phonetic spelling of one lower-case Latin word. */
export function phonetic(w: string): string {
  if (!w) return "";
  let out = "";
  // index of the last vowel group: a single 'a' there followed by consonants is written long (کامران, گجران)
  let lastV = -1;
  for (let i = w.length - 1; i >= 0; i--) if (isV(w[i])) { lastV = i; break; }

  for (let i = 0; i < w.length;) {
    const rest = w.slice(i);
    const start = i === 0;
    const end = (n: number) => i + n >= w.length;
    const take = (n: number, s: string) => { out += s; i += n; };

    // word-initial vowels
    if (start) {
      if (rest.startsWith("aa")) { take(2, "آ"); continue; }
      if (rest.startsWith("ai") || rest.startsWith("ay")) { take(2, "ای"); continue; }
      if (rest.startsWith("au") || rest.startsWith("ao") || rest.startsWith("ou")) { take(2, "او"); continue; }
      if (rest.startsWith("ee") || rest.startsWith("ei")) { take(2, "ای"); continue; }
      if (rest.startsWith("oo")) { take(2, "او"); continue; }
      if (rest[0] === "a") { take(1, "ا"); continue; }
      if (rest[0] === "e" || rest[0] === "i") { take(1, "ا"); continue; }
      if (rest[0] === "o" || rest[0] === "u") { take(1, "او"); continue; }
    }
    // final -ah / -eh → ہ
    if ((rest === "ah" || rest === "eh") && i > 0) { take(2, "ہ"); continue; }
    // consonant digraphs (aspirated and Arabic/Persian sounds)
    const di: Record<string, string> = { kh: "خ", gh: "غ", sh: "ش", ch: "چ", zh: "ژ", bh: "بھ", ph: "پھ", th: "تھ", dh: "دھ", jh: "جھ", rh: "رھ", tt: "ٹ", dd: "ڈ", rr: "ڑ" };
    const two = rest.slice(0, 2);
    if (di[two]) { take(2, di[two]); continue; }
    // other doubled consonants collapse
    if (rest.length >= 2 && rest[0] === rest[1] && !isV(rest[0])) { i += 1; continue; }

    const c = rest[0];
    if (isV(c)) {
      if (rest.startsWith("aa")) { take(2, "ا"); continue; }
      if (rest.startsWith("ee") || rest.startsWith("ie") || rest.startsWith("ey")) { take(2, end(2) ? "ی" : "ی"); continue; }
      if (rest.startsWith("ai") || rest.startsWith("ay")) { take(2, end(2) ? "ے" : "ی"); continue; }
      if (rest.startsWith("oo") || rest.startsWith("ou") || rest.startsWith("au") || rest.startsWith("ao")) { take(2, "و"); continue; }
      if (end(1)) {   // final vowel
        take(1, c === "a" ? "ا" : c === "e" ? "ے" : c === "i" ? "ی" : "و");
        continue;
      }
      if (c === "a") { take(1, i === lastV && !isV(w[i + 1] ?? "") ? "ا" : ""); continue; }
      if (c === "e") { take(1, "ی"); continue; }
      if (c === "o") { take(1, "و"); continue; }
      take(1, "");  // short i / u are not written
      continue;
    }
    const single: Record<string, string> = {
      b: "ب", c: "ک", d: "د", f: "ف", g: "گ", h: "ہ", j: "ج", k: "ک", l: "ل", m: "م", n: "ن", p: "پ",
      q: "ق", r: "ر", s: "س", t: "ت", v: "و", w: "و", x: "کس", y: "ی", z: "ز",
    };
    if (c === "c" && (rest[1] === "e" || rest[1] === "i")) { take(1, "س"); continue; }
    if (c === "y" && end(1)) { take(1, "ی"); continue; }
    take(1, single[c] ?? c);
  }
  return out;
}

// ---------------------------------------------------------------- public API
const LATIN = /[A-Za-z]/;
const ARABIC = /[؀-ۿ]/;

/** True when the text has English letters worth converting (and isn't an email/URL). */
export function needsUrdu(text: string): boolean {
  if (!text || !LATIN.test(text)) return false;
  if (/@|https?:\/\/|www\./i.test(text)) return false;
  return true;
}

/** Long free text (sentences) is better rewritten by the user than transliterated. */
export function looksLikeSentence(text: string): boolean {
  return text.trim().split(/\s+/).length > 8;
}

/**
 * Convert Roman/English-letter text to Urdu script. Digits, codes (e.g. "35202-1234567-1",
 * "F-7/2", "B-12") and anything already in Urdu are kept as typed.
 */
export function toUrdu(text: string): string {
  if (!needsUrdu(text)) return text;
  // Address shorthands first: "H#12", "H. No 12", "St# 4" → "مکان نمبر 12"
  let src = text
    .replace(/\bson[\s-]+in[\s-]+law\b/gi, " داماد ").replace(/\bdaughter[\s-]+in[\s-]+law\b/gi, " بہو ")
    .replace(/\bfather[\s-]+in[\s-]+law\b/gi, " سسر ").replace(/\bmother[\s-]+in[\s-]+law\b/gi, " ساس ")
    .replace(/\bbrother[\s-]+in[\s-]+law\b/gi, " بہنوئی ").replace(/\bsister[\s-]+in[\s-]+law\b/gi, " بھابھی ")
    .replace(/\bh\s*\.?\s*(#|no\.?\b)\s*/gi, " house no ")
    .replace(/\bst(reet)?\s*\.?\s*(#|no\.?\b)\s*/gi, " street no ")
    .replace(/\bp\s*\.?\s*o\s*\.?(?=\s|,|$)/gi, " po ")
    .replace(/#/g, " no ");

  // tokens: codes (letters/digits joined by - or / and containing a digit), words, whitespace, punctuation
  const raw = src.match(/[A-Za-z0-9]+(?:[-/][A-Za-z0-9]+)+|[A-Za-z][A-Za-z'’]*|\d+|\s+|[^\sA-Za-z0-9]/g) ?? [];
  // "Abdul-Rehman" (no digit) is two words, not a code
  const tokens = raw.flatMap((t) => (/[-/]/.test(t) && !/\d/.test(t) ? t.split(/([-/])/) : [t]));
  const allCaps = src === src.toUpperCase();
  const out: string[] = [];
  let joinPending = false;
  let prevWord = "";
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) continue;
    if (/^\s+$/.test(tok)) { if (!joinPending) out.push(" "); continue; }
    if (/\d/.test(tok)) { out.push(tok); joinPending = false; prevWord = ""; continue; }     // codes and numbers as typed
    if (ARABIC.test(tok)) { out.push(tok); joinPending = false; prevWord = ""; continue; }
    if (!/^[A-Za-z]/.test(tok)) {
      if (tok === "." && ABBR.has(prevWord)) { prevWord = ""; continue; }
      out.push(tok === "," ? "،" : tok === "?" ? "؟" : tok === ";" ? "؛" : tok);
      prevWord = "";
      continue;
    }

    const w = tok.toLowerCase().replace(/['’]/g, "");
    prevWord = w;
    // Initials, block letters, Roman numerals and short acronyms stay as typed (Block B, Gulberg III, GB).
    const keepLatin = !DICT.has(w) && (ROMAN.test(w) || w.length === 1 || (tok === tok.toUpperCase() && tok.length <= 3 && (!allCaps || tok.length <= 2)));
    if (keepLatin) { out.push(tok); joinPending = false; continue; }
    let ur = DICT.get(w);
    if (ur === undefined) {
      const suf = SUFFIXES.find(([e]) => w.length > e.length + 2 && w.endsWith(e));
      if (suf) { const base = w.slice(0, -suf[0].length); ur = (DICT.get(base) ?? phonetic(base)) + suf[1]; }
      else ur = phonetic(w);
    }
    if (joinPending) {
      // عبدال + رحمان: drop a leading ال on the joined word to avoid doubling
      ur = ur.replace(/^ال/, "");
      if (out.length && out[out.length - 1] === " ") out.pop();
    }
    out.push(ur);
    joinPending = JOIN_NEXT.has(w) && i + 2 < tokens.length && /^[A-Za-z]/.test(tokens[i + 2] ?? "");
  }
  return out.join("").replace(/\s{2,}/g, " ").replace(/\s+([،.؛؟)])/g, "$1").trim();
}
