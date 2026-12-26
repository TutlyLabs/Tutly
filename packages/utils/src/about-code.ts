const CODE = new RegExp(
  [
    String.raw`\b(html5?|css|js|javascript|typescript|react|next[. ]?js|node|mern|spring boot|java|python|cpp|sql|mysql|postgres(ql)?|mongo(db)?|dbms|git(hub)?|dsa)\b`,
    String.raw`\bc\+\+`,
    String.raw`\b(programming|problem solving) (in|with) c\b`,
    String.raw`\bc (programming|language)\b`,
    String.raw`\b(cod(e|ing)|program(s|ming|mer)?|software|databases?|algorithms?|data structures?|data science|computer science|machine learning)\b`,
    String.raw`\b(web|app) (development|design|programming)\b|full.?stack|front.?end|back.?end`,
  ].join("|"),
  "i",
);

/** Playgrounds and coding platforms only help in a course about code. */
export const isAboutCode = (courseTitle: string) => CODE.test(courseTitle);
