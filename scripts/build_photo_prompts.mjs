import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { BUILTIN_COLLOCATIONS } from '../js/data/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const BASE_PREFIX =
  'Realistic candid DSLR documentary photograph in natural lighting, 16:9 widescreen, sharp focus, authentic photography style, strictly no text overlays, no readable words or letters, no watermarks: ';

const SCENES = {
  // ===== Level 1 (1 - 40) =====
  1: 'in a sunlit pottery studio, a smiling beginner student laughing good-naturedly at a slightly lopsided clay bowl on a spinning wheel while an encouraging instructor smiles beside them',
  2: 'heavy rain pouring down onto an empty outdoor park concert stage with glistening wet folding chairs, puddles reflecting warm stage lights, and dark storm clouds overhead',
  3: 'by a cozy home entryway door on a chilly misty night, a woman wrapping a thick warm wool coat and knit scarf around her shoulders before stepping outside',
  4: 'in a sunlit modern office lounge, two colleagues stepping away from their laptop desks to stretch comfortably and enjoy warm ceramic mugs of tea by a large window',
  5: 'in a warm home kitchen in the evening, a smiling man standing at a stainless-steel sink washing dinner plates with a soapy sponge under running water',
  6: 'at a sunlit wooden cafe table, a thoughtful young woman calmly comparing two different color fabric and interior design swatches laid side by side, chin resting lightly on her hand',
  7: 'dusk view from an overpass of a multi-lane urban highway packed bumper-to-bumper with cars in heavy traffic, glowing red taillights and headlights stretching into the distance',
  8: 'in a bright train station concourse, two close friends with rolling suitcases smiling warmly and waving goodbye while holding their smartphones to stay connected',
  9: 'inside a commercial airplane cabin before takeoff, attentive seated passengers looking forward at a uniformed flight attendant demonstrating seatbelt safety in the aisle',
  10: 'in a bright home kitchen, a smiling woman unpacking a wooden delivery crate of fresh colorful vegetables and fruit onto a counter beside a tablet with a clean text-free interface',
  11: 'in a sunlit modern airport terminal, two travelers in smart casual attire hurrying briskly with carry-on rolling suitcases along the concourse toward a boarding area',
  12: 'in a bright modern corporate reception lobby with indoor plants and stylish armchairs, a polite receptionist gesturing welcomingly toward a comfortable lounge seat for a visitor',
  13: 'close-up on a sunlit wooden morning table as dark rich espresso coffee with golden crema pours into a ceramic cup beside roasted coffee beans',
  14: 'in a bright airy bedroom in morning sunlight, a person neatly smoothing crisp white cotton bedding and plumping pillows to make the bed',
  15: 'outdoors in a sunlit green park, two smiling friends making a warm trustworthy handshake with genuine expressions of mutual trust',
  16: 'in a modern office corridor, an employee with an honest sheepish smile touching his forehead candidly while explaining forgetting a meeting to an understanding coworker',
  17: 'at a bright home desk, a woman speaking politely on a smartphone while holding a pen over an open paper weekly planner to schedule a clinic appointment',
  18: 'joyful outdoor garden wedding reception under warm string lights at twilight where well-dressed guests laugh and clink sparkling glasses in celebration',
  19: 'on a wooden lunch counter in natural daylight, a sesame cheeseburger with french fries on a tray contrasted beside a fresh colorful green salad bowl',
  20: 'modern clean glass-enclosed bathroom shower with warm water droplets spraying from a chrome rainfall showerhead, gentle steam, and a folded white cotton towel nearby',
  21: 'over-the-shoulder shot in a bright seminar room of a participant writing neat notes with a pen in a spiral notebook while a presenter stands near blurred color charts in the background',
  22: 'at a sunny breakfast table, a person tilting a completely empty clear glass milk bottle over a bowl of dry cereal with a mildly surprised expression',
  23: 'at a modern office elevator, a friendly woman inside smiling and pressing her hand against the open stainless-steel door to hold it for a colleague hurrying over with folders',
  24: 'in a modern creative studio, two smiling app developers celebrating quietly beside a desk monitor displaying a clean upward green line graph and a smartphone on a stand',
  25: 'on a rainy city sidewalk, a commuter in a blazer without an umbrella standing stuck under a narrow shop awning looking regretfully at heavy rain pouring onto the street',
  26: 'evening view into a warm cozy candlelit Italian restaurant where every single wooden table is filled with happy diners enjoying pasta dishes',
  27: 'in a sunlit tidy bedroom near an open oak wardrobe, a young man putting on a tailored charcoal blazer over a crisp white dress shirt before heading out',
  28: 'at a bright study table, an encouraging language coach wearing a light headset giving a warm smile and thumbs-up to a confident adult learner practicing pronunciation',
  29: 'in a softly lit bedroom at night under warm bedside lamp light, a person deliberately placing a glowing smartphone face-down on a wooden nightstand beside an analog alarm clock',
  30: 'amber glass medicine bottles stored safely inside a cool shaded cabinet contrasted with bright hot summer sunbeams shining onto a window ledge in the background',
  31: 'at a modern office reception desk, a courteous woman wearing a telephone headset speaking attentively and jotting down a caller message with a pen on a small notepad',
  32: 'in a sunlit cafe, an experienced senior mentor offering warm supportive career advice while reviewing a portfolio folder with an attentive young job candidate in a suit',
  33: 'on an evening city street under warm streetlights, two commuters jogging lightly along a sidewalk toward a modern city bus stopped at the curb with open glowing doors',
  34: 'at a modern transit customer service counter, a uniformed staff member bowing slightly with a sincere apologetic expression toward an understanding traveler with luggage',
  35: 'in a softly lit cozy nursery, a parent quietly tiptoeing across a rug with one finger gently raised to their lips while a baby sleeps peacefully in a wooden crib behind them',
  36: 'over-the-shoulder view of a remote employee at a tidy desk looking at a widescreen monitor displaying a lively grid of dozens of smiling colleagues in an online town hall meeting',
  37: 'in morning sunlight at an outdoor farmers market stall overflowing with woven baskets of fresh organic strawberries, oranges, apples, grapes, peaches, and blueberries',
  38: 'in a living room decorated with colorful balloons and wrapped gift boxes, two smiling friends whispering conspiratorially together while preparing a surprise party',
  39: 'in a bright office, two coworkers leaning over an open laptop on a wooden desk, one pointing casually at a clean colorful pie-and-bar chart graphic on screen',
  40: 'in a quiet sunlit study room, a focused job seeker in smart casual attire researching on a laptop with neatly arranged notebooks and a highlighter pen before an interview',

  // ===== Level 2 (41 - 80) =====
  41: 'in a vibrant modern office on late Friday afternoon, an energetic team gathered around laptops exchanging high-fives as they finish a project right on time',
  42: 'across a sleek glass conference room table after a long negotiation, two business delegations smiling with relief and shaking hands warmly over closed folders',
  43: 'split lifestyle composition of a calm professional closing a laptop on a tidy desk by a sunlit window and picking up a yoga mat and water bottle for peaceful evening rest',
  44: 'in a logistics office, two operations managers nodding in agreement as they combine two small half-empty shipping boxes into one neatly packed parcel beside a calculator',
  45: 'at a wooden retail planning table, two financial and merchandising analysts comparing seasonal products—a folded cozy winter wool sweater beside summer sunglasses and a straw hat—next to a widescreen laptop displaying a clear twelve-bar monthly sales bar chart with tall summer and winter peaks and a calculator',
  46: 'in a modern economic briefing room, a senior financial analyst in a tailored blazer pointing confidently at a large wall monitor displaying a detailed multi-column historical chart with plotted data points that climbs in earlier periods and levels off into a steady horizontal plateau across the latest bars',
  47: 'candid dynamic shot in a busy architectural studio where a focused team works against a tight deadline: one project lead checks a wristwatch urgently while handing rolled blueprints to a colleague typing intently on a laptop, with a classic round wall clock clearly visible in the background',
  48: 'at a sunny coastal park community booth, smiling volunteers holding reusable cloth tote bags and glass water bottles beside a clean display about ocean plastic reduction',
  49: 'commuters at a bright train platform smiling while tapping star-rating icons on their smartphones, paired with an analyst viewing colorful survey bar charts on a laptop',
  50: 'inside a bustling modern electric bicycle showroom in daylight, multiple customers eagerly inspecting and purchasing sleek e-bikes while a display screen behind the counter shows a colorful multi-column bar chart rising steeply upward',
  51: 'at the start of a workshop in a bright meeting room, a lively facilitator telling an expressive funny travel story with hand gestures as seated newcomers burst into relaxed laughter',
  52: 'inside a sunlit art museum atrium, visitors checking their watches calmly near velvet entry ropes as soft afternoon light streams across marble floors before closing time',
  53: 'macro nature documentary shot of a honeybee covered in golden pollen landing gently on a bright orchard blossom in a sunlit green farm field',
  54: 'two friends chatting over coffee as one enthusiastically shows smartphone photos of a glowing theater stage and points to seats on a digital seating map',
  55: 'energetic marketing team standing in a creative studio around a large map pinned with colorful markers across regions, launching a nationwide campaign together',
  56: 'in a cozy armchair by a window transitioning from afternoon to dusk, a reader completely absorbed in a hardcover novel while a wall clock shows hours have flown by',
  57: 'in a sunlit corner office overlooking a city skyline, a businesswoman Elena smiling warmly and shaking hands across a wooden table with a retail executive over signed folders',
  58: 'travelers with carry-on bags smiling as a courteous driver welcomes them aboard a clean complimentary hotel shuttle van parked outside a modern hotel entrance',
  59: 'on an outdoor athletics track or soccer pitch at sunset, teammates embracing supportively on the sidelines after a close exciting match, proud despite narrowly missing victory',
  60: 'in a bright university administration office, a student politely handing an official stamped medical clinic envelope to an understanding advisor at a desk',
  61: 'a photographer outdoors at golden hour looking delightedly at a remarkably crisp vibrant landscape preview on the back screen of a new mirrorless digital camera',
  62: 'in a modern eco-conscious office, coworkers placing used paper sheets neatly into a recycling bin while reviewing documents paperlessly on tablets',
  63: 'inside a sleek network operations room, two software engineers closely watching live colorful server traffic waveform graphs across dual ultrawide monitors',
  64: 'around a bright meeting table, a calm team leader raising a gentle open palm to pause a hasty debate while pointing thoughtfully toward unexamined data charts',
  65: 'at a boutique customer service counter, a friendly clerk scanning a neatly returned boxed item and tapping a card terminal to process a smooth refund for a smiling customer',
  66: 'in a clean auto repair garage, a friendly mechanic holding a clipboard and calculator while gesturing over an open car hood to explain an approximate repair estimate to a car owner',
  67: 'at a rural countryside bus stop surrounded by empty fields, a local journalist photographing a quiet country road for an infrastructure report',
  68: 'in an e-commerce fulfillment warehouse at midday, a worker sealing a brown shipping box on a conveyor belt beside a wall clock set just before two o clock',
  69: 'in a high-tech engineering lab, a university intern wearing safety glasses assembling a robotics prototype hands-on alongside a guiding senior engineer',
  70: 'in an executive boardroom overlooking a busy customer support floor through glass walls, directors nodding seriously while reviewing staffing charts together',
  71: 'on a sunny cafe patio with an extra empty chair at the table, a young woman smiling and texting a friend an open invitation on her smartphone around midday',
  72: 'a guest conference speaker at a hotel reception desk smiling as corporate event organizers handle the hotel check-in and travel receipts seamlessly',
  73: 'in a bright UX research studio, a product designer interviewing an everyday customer testing a tablet app while taking insightful notes with a stylus',
  74: 'close-up of a tidy wooden desk on Monday morning where a person checks off neat weekly milestone boxes in a clean minimalist planner beside a cup of tea',
  75: 'in a bright laboratory, two scientists examining a small tray of plant samples under a microscope with thoughtful cautious expressions, refraining from early conclusions',
  76: 'early morning inside an independent neighborhood cafe before opening, the owner carefully checking espresso bean inventory and financial notebooks behind the counter',
  77: 'daylight documentary view of a scenic coastal road after a storm with cracked asphalt segments, washed-up driftwood, and orange safety cones along the seawall',
  78: 'in a sunlit office, a polite junior colleague holding a tablet draft standing beside a busy senior editor desk, asking for ten minutes of feedback',
  79: 'in a modern international office, two analysts smiling at a large monitor showing twelve distinct ascending teal and navy monthly bar columns with plotted data markers trending steadily upward',
  80: 'in a serious project meeting, a composed team leader standing calmly at the head of the table with hand over chest, taking full ownership while supporting their team',

  // ===== Level 3 (81 - 120) =====
  81: 'underwater marine documentary photograph showing half of a shallow ocean coral reef vibrant with colorful fish and the adjacent half bleached pale under warm sun rays',
  82: 'warm cozy independent neighborhood bookstore interior with wooden bookshelves seen beside a delivery van stacked with brown online-shopping parcels outside the window',
  83: 'around an academic foundation boardroom table, every single committee member raising their hand simultaneously in unanimous agreement with warm smiles',
  84: 'in a bright sunlit living room on a cushioned mat, a person doing a gentle seated lower-back stretch with a relaxed relieved expression alongside a physical therapist',
  85: 'on an antique library table under a warm brass desk lamp, a historian wearing white cotton gloves carefully examining newly found vintage handwritten letters beside sheet music',
  86: 'cinematic conceptual business photo of a solid glass jar or vault reserve beside a calm executive reviewing balanced financial charts while rain falls outside the office window',
  87: 'on a university campus courtyard, an experienced industry mentor and an eager student walking across an architectural footbridge together while discussing a laptop blueprint',
  88: 'scenic wide aerial-style landscape showing a peaceful quiet traditional countryside village nestled in green hills with a distant gleaming skyscraper skyline on the horizon',
  89: 'imposing neoclassical central bank building facade in crisp morning light with subtle financial chart reflections in a modern glass foreground',
  90: 'at a bright neighborhood town hall meeting, a sea of smiling local residents raising green voting cards together in overwhelming support of a community park model',
  91: 'in an international airport arrivals hall, two travelers sitting on a bench surrounded by heavy suitcases looking utterly exhausted and rubbing their eyes after a long-haul flight',
  92: 'in a stylish retail street, young shoppers looking at vibrant visual feeds on their smartphones that mirror the colorful fashion displays in shop windows around them',
  93: 'inside a clean food import warehouse, a quality inspector in a white coat with a digital scanner carefully checking compliance seals on stacked wooden crates of produce',
  94: 'inside a municipal council chamber, passionate speakers on opposite sides gesturing animatedly at podiums during a lively public debate over urban traffic policy',
  95: 'modern clean-energy highway rest station where a sleek heavy-duty semi-truck refuels at a futuristic clean hydrogen dispenser against a clear blue sky',
  96: 'in a bright hospital corridor, two senior hospital directors in suits and white coats conversing seriously while walking past busy nursing stations',
  97: 'inside a gleaming biotechnology lab atrium, two startup founders in lab coats and blazers shaking hands firmly to seal a strategic research partnership',
  98: 'waterfront harbor district bathed in golden sunset light where historic brick warehouses have been beautifully transformed into modern glass promenades, cafes, and parks',
  99: 'in a high-rise corporate boardroom, two skeptical board members leaning back with furrowed brows and crossed arms while looking thoughtfully at a world map projection',
  100: 'an IT specialist standing before towering archive shelves stacked ceiling-high with hundreds of file binders beside a single sleek laptop ready for data migration',
  101: 'in a modern corporate conference room, finance and IT managers seated around a wooden table assigning budget binders and new laptops to an expanded cybersecurity training team gathered with headsets and monitors',
  102: 'in a bright cardiology clinic, a compassionate doctor showing a clear healthy heart waveform on a clean tablet screen to a relieved middle-aged patient',
  103: 'in a bright design workshop, two colleagues looking puzzled and surprised as they hold up two mismatched halves of an architectural scale model built from separate drawings, illustrating a communication misunderstanding',
  104: 'close-up on a mahogany conference table of two executives formally reviewing a paper contract with a fountain pen beside a sleek desk calendar spanning thirty days',
  105: 'city policymakers in suits and environmental engineers in hardhats standing side by side on a rooftop overlooking a clearing city skyline with clean wind turbines in the distance',
  106: 'at 3 A.M. under cool fluorescent office lighting, a tired night-shift worker rubbing his temples beside multiple empty coffee cups and glowing monitors',
  107: 'inside a clean modern automated factory, a smiling operations director watching smooth robotic arms assemble products effortlessly along a bright production line',
  108: 'outside a rain-soaked sports stadium with closed gates, disappointed fans wearing team scarves looking down in dismay as rain falls on the empty plaza',
  109: 'in a bright sunlit tech office on a Thursday afternoon, happy employees packing up backpacks cheerfully for a long weekend while productivity charts trend upward',
  110: 'in a warm community auditorium, a relatable woman speaker on stage speaking from the heart while young parents in the audience nod with deeply moved empathetic smiles',
  111: 'inside a sterile ultra-clean medical device laboratory, technicians in protective gear testing precision surgical instruments under bright inspection lights',
  112: 'in a sunny open-plan office on a summer afternoon, cheerful employees smiling, chatting energetically, and collaborating happily in a bright relaxed atmosphere',
  113: 'in an e-commerce operations office, two managers leaning forward attentively at a large monitor displaying a detailed multi-bar order dashboard where a plotted line trends high across ten data points before dropping sharply in red at the right end',
  114: 'inside a well-organized neighborhood hardware store, neatly stocked shelves filled with plenty of clean white air and water replacement filters within easy reach',
  115: 'a welcoming boutique hotel glowing warmly with guests inside its lobby while dramatic dark storm clouds begin parting to reveal golden sunlight overhead',
  116: 'in a university research conference room, a respected female scientist Dr. Tanaka standing centrally as international researchers gather around her in collaborative agreement',
  117: 'at an elegant candlelit restaurant rehearsal dinner table, smiling older parents warmly reaching out to pick up the leather bill folder for a grateful young couple',
  118: 'in a clinical research laboratory, two medical researchers examining test vials and statistical scatter plots on a monitor with questioning skeptical expressions',
  119: 'clean minimalist back-office desk where a single sleek tablet with green checkmarks replaces a neat small stack of old paper invoices, calm efficient workflow',
  120: 'in a bustling convention center lobby, two former college roommates dressed in conference badges recognizing each other and breaking into joyful surprised smiles before hugging',
};

if (Object.keys(SCENES).length !== 120) {
  throw new Error(`Expected 120 scenes, got ${Object.keys(SCENES).length}`);
}

const manifest = BUILTIN_COLLOCATIONS.map((it) => {
  const scene = SCENES[it.id];
  if (!scene) throw new Error(`Missing scene for id ${it.id}`);
  const pad = String(it.id).padStart(3, '0');
  return {
    id: it.id,
    imageName: `col_${pad}`,
    collocation: it.collocation,
    sentence: it.sentence,
    prompt: `${BASE_PREFIX}${scene}.`,
  };
});

const outPath = path.join(ROOT, 'scripts/photo_prompts.json');
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2), 'utf8');
console.log(`Wrote 120 bespoke DSLR photo prompts -> ${outPath}`);
