/* Khotwa — areas and suggested goals.
   kind: "action" (scored), "result" (tracked), "money" (tracked income) */
window.KH_AREAS = [
  { id: "health",  icon: "💪", name: { en: "Health & fitness", fr: "Santé & forme", ar: "الصحة واللياقة" } },
  { id: "money",   icon: "💰", name: { en: "Money", fr: "Argent", ar: "المال" } },
  { id: "work",    icon: "💼", name: { en: "Work & business", fr: "Travail & business", ar: "العمل والمشاريع" } },
  { id: "learn",   icon: "📚", name: { en: "Learning", fr: "Apprentissage", ar: "التعلّم" } },
  { id: "faith",   icon: "🕌", name: { en: "Faith", fr: "Foi", ar: "الدين" } },
  { id: "family",  icon: "👨‍👩‍👧", name: { en: "Family & friends", fr: "Famille & amis", ar: "العائلة والأصدقاء" } },
  { id: "mind",    icon: "🧠", name: { en: "Discipline & mind", fr: "Discipline & mental", ar: "الانضباط والذهن" } },
  { id: "social",  icon: "📱", name: { en: "Content & social", fr: "Contenu & réseaux", ar: "المحتوى والسوشيال" } }
];

window.KH_GOALS = {
  health: [
    { id: "workouts", target: 16, unit: "", kind: "action", name: { en: "Workout sessions", fr: "Séances de sport", ar: "حصص الرياضة" } },
    { id: "nojunk",   target: 20, unit: "", kind: "action", name: { en: "Days without junk food", fr: "Jours sans malbouffe", ar: "أيام بدون أكل سريع" } },
    { id: "steps",    target: 25, unit: "", kind: "action", name: { en: "Days with 8,000 steps", fr: "Jours à 8 000 pas", ar: "أيام بـ 8000 خطوة" } },
    { id: "weight",   target: 3,  unit: "kg", kind: "result", name: { en: "Kilos lost", fr: "Kilos perdus", ar: "كيلوغرامات مفقودة" } }
  ],
  money: [
    { id: "income",   target: 10000, unit: "$cur", kind: "money", name: { en: "Money earned", fr: "Argent gagné", ar: "المال المكتسب" } },
    { id: "saved",    target: 2000,  unit: "$cur", kind: "result", name: { en: "Money saved", fr: "Argent épargné", ar: "المال المدّخر" } },
    { id: "nospend",  target: 12,    unit: "", kind: "action", name: { en: "No-spend days", fr: "Jours sans dépense", ar: "أيام بلا مصاريف" } },
    { id: "budget",   target: 30,    unit: "", kind: "action", name: { en: "Days I wrote down my spending", fr: "Jours où je note mes dépenses", ar: "أيام سجّلت فيها مصاريفي" } }
  ],
  work: [
    { id: "deep",     target: 20, unit: "", kind: "action", name: { en: "Deep work sessions", fr: "Sessions de travail profond", ar: "جلسات عمل مركّز" } },
    { id: "outreach", target: 100, unit: "", kind: "action", name: { en: "Outreach messages", fr: "Messages de prospection", ar: "رسائل التواصل مع العملاء" } },
    { id: "calls",    target: 30, unit: "", kind: "action", name: { en: "Sales calls", fr: "Appels de vente", ar: "مكالمات البيع" } },
    { id: "clients",  target: 4,  unit: "", kind: "result", name: { en: "New clients won", fr: "Nouveaux clients", ar: "عملاء جدد" } }
  ],
  learn: [
    { id: "hours",    target: 20,  unit: "h", kind: "action", name: { en: "Learning hours", fr: "Heures d'apprentissage", ar: "ساعات التعلّم" } },
    { id: "pages",    target: 300, unit: "", kind: "action", name: { en: "Pages read", fr: "Pages lues", ar: "صفحات مقروءة" } },
    { id: "lang",     target: 25,  unit: "", kind: "action", name: { en: "Days practising a language", fr: "Jours de pratique d'une langue", ar: "أيام ممارسة لغة" } }
  ],
  faith: [
    { id: "prayers",  target: 30, unit: "", kind: "action", name: { en: "Days with all prayers on time", fr: "Jours avec toutes les prières à l'heure", ar: "أيام صلاة كل الفروض في وقتها" } },
    { id: "quran",    target: 60, unit: "", kind: "action", name: { en: "Quran pages read", fr: "Pages de Coran lues", ar: "صفحات القرآن المقروءة" } },
    { id: "adhkar",   target: 30, unit: "", kind: "action", name: { en: "Days with morning & evening adhkar", fr: "Jours avec adhkar matin et soir", ar: "أيام أذكار الصباح والمساء" } }
  ],
  family: [
    { id: "calls_fam", target: 12, unit: "", kind: "action", name: { en: "Calls to family", fr: "Appels à la famille", ar: "مكالمات للعائلة" } },
    { id: "outings",   target: 4,  unit: "", kind: "action", name: { en: "Quality outings", fr: "Sorties de qualité", ar: "خرجات مع الأحبة" } },
    { id: "nophone",   target: 20, unit: "", kind: "action", name: { en: "Phone-free dinners", fr: "Dîners sans téléphone", ar: "عشاء بدون هاتف" } }
  ],
  mind: [
    { id: "early",    target: 25, unit: "", kind: "action", name: { en: "Days up before 6:30", fr: "Jours levé avant 6h30", ar: "أيام الاستيقاظ قبل 6:30" } },
    { id: "journal",  target: 25, unit: "", kind: "action", name: { en: "Journal entries", fr: "Entrées de journal", ar: "تدوينات يومية" } },
    { id: "screen",   target: 20, unit: "", kind: "action", name: { en: "Days under 2h of social media", fr: "Jours sous 2h de réseaux", ar: "أيام أقل من ساعتين سوشيال" } }
  ],
  social: [
    { id: "posts",    target: 20,   unit: "", kind: "action", name: { en: "Posts published", fr: "Publications", ar: "منشورات منشورة" } },
    { id: "reels",    target: 12,   unit: "", kind: "action", name: { en: "Videos recorded", fr: "Vidéos tournées", ar: "فيديوهات مصوّرة" } },
    { id: "followers",target: 1000, unit: "", kind: "result", name: { en: "New followers", fr: "Nouveaux abonnés", ar: "متابعون جدد" } }
  ]
};

window.KH_CURRENCIES = [
  { code: "MAD", label: { en: "DH", fr: "DH", ar: "درهم" } },
  { code: "EUR", label: { en: "€", fr: "€", ar: "€" } },
  { code: "USD", label: { en: "$", fr: "$", ar: "$" } }
];
