/** Days from today, in English and in words as they are typed in India. */
export const DAY_WORDS: readonly (readonly [ahead: number, words: string])[] = [
  [0, "today|aaj|aaje|ajj|ee ?roju|ivala|innaiku|inniku|indru|ivattu|innu"],
  [0, "आज|আজ|આજે|ਅੱਜ|ଆଜି|ఈ ?రోజు|ఇవాళ|இன்று|ಇಂದು|ಇವತ್ತು|ഇന്ന്"],
  [1, "tomm?orr?ow|tmrw|tmr|tmw|kal|udya|repu|naa?laiku|naalai|naa?le"],
  [1, "कल|उद्या|কাল|আগামীকাল|કાલે|ਕੱਲ੍ਹ|କାଲି|రేపు|நாளை|ನಾಳೆ|നാളെ"],
  [2, "(?:the )?day after tomorrow|parso|porshu|ellundi|naalanniku|naadiddu"],
  [2, "परसों|परवा|পরশু|ఎల్లుండి|ನಾಡಿದ್ದು|മറ്റന്നാൾ"],
];

export const DAILY_WORDS =
  "daily|every ?day|each day|roz|roj|prati ?din|prathi ?roju|dinamum" +
  "|रोज़?|प्रतिदिन|রোজ|દરરોજ|ప్రతి ?రోజు|தினமும்|ಪ್ರತಿದಿನ";

/** The first three letters decide the day. */
export const WEEKDAY =
  "mon(?:days?)?|tue(?:s(?:days?)?)?|wed(?:s|nesdays?)?|thu(?:rs?(?:days?)?)?" +
  "|fri(?:days?)?|sat(?:urdays?)?|sun(?:days?)?" +
  "|soma?va+r(?:am)?|mangala?va+r(?:am)?|budha?va+r(?:am)?|guruva+r(?:am)?" +
  "|shukra?va+r(?:am)?|shaniva+r(?:am)?|raviva+r(?:am)?|a+diva+ram";

const WEEKDAY_NUMBERS: Record<string, number> = {
  ...{ mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 },
  ...{ som: 1, man: 2, bud: 3, gur: 4, shu: 5, sha: 6, rav: 7, adi: 7, aad: 7 },
};

export const weekdayNumber = (word: string) =>
  WEEKDAY_NUMBERS[word.slice(0, 3).toLowerCase()] ?? 0;

export const MONTH =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?" +
  "|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

export const monthNumber = (word: string) =>
  MONTHS.indexOf(word.slice(0, 3).toLowerCase()) + 1;

const COUNTS = "one two three four five six seven eight nine ten".split(" ");

export const COUNT = `\\d{1,3}|an?|${COUNTS.join("|")}`;

export function countOf(word: string): number {
  if (/^\d/.test(word)) return Number(word);
  return COUNTS.indexOf(word.toLowerCase()) + 1 || 1;
}
