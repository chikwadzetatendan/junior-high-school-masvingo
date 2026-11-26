// Database schema, first-run seeding and shared helpers.

import { hashPassword } from "./auth.js";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_admin ON sessions (admin_id)`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'School News',
    excerpt TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    image_url TEXT,
    published_at TEXT NOT NULL,
    featured INTEGER NOT NULL DEFAULT 0,
    views INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at TEXT,
    location TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    department TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'teacher',
    photo_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 100
  )`,
  `CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT 'General enquiry',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ref TEXT NOT NULL UNIQUE,
    learner_name TEXT NOT NULL,
    dob TEXT NOT NULL DEFAULT '',
    gender TEXT NOT NULL DEFAULT '',
    current_school TEXT NOT NULL DEFAULT '',
    grade7_year TEXT NOT NULL DEFAULT '',
    guardian_name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    form TEXT NOT NULL DEFAULT 'Form One',
    subjects TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS application_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'other',
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    storage_key TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_documents_application ON application_documents (application_id)`,
  `CREATE TABLE IF NOT EXISTS gallery_albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    cover_url TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS gallery_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    album_id INTEGER,
    title TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS testimonials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    quote TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS faqs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    sort_order INTEGER NOT NULL DEFAULT 100
  )`,
  `CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message TEXT NOT NULL,
    link_label TEXT NOT NULL DEFAULT '',
    link_url TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_news_published ON news (published_at)`,
  `CREATE INDEX IF NOT EXISTS idx_events_starts ON events (starts_at)`,
  `CREATE INDEX IF NOT EXISTS idx_enquiries_created ON enquiries (created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_applications_created ON applications (created_at)`,
];

export const PUBLIC_SETTINGS = [
  "school_name",
  "motto",
  "motto_meaning",
  "tagline",
  "hero_title",
  "hero_subtitle",
  "address",
  "phone",
  "email",
  "website_url",
  "office_hours",
  "curriculum",
  "head_name",
  "head_title",
  "head_message",
  "levels",
  "teacher_ratio",
  "olevel_pass",
  "alevel_pass",
  "admissions_open",
  "admissions_year",
  "facebook_url",
  "instagram_url",
  "whatsapp_number",

];

const SETTINGS_SEED = {
  school_name: "Junior High School",
  motto: "After Instruction, We Soar",
  motto_meaning: "Moniti Meliora Sequamur — guided by instruction, we strive for better things",
  tagline:
    "A private Cambridge day and boarding school in Rhodhene, Masvingo, walking with learners from Form One to Upper Sixth.",
  hero_title: "A Cambridge education that takes learners further",
  hero_subtitle:
    "Forms One to Six in Rhodhene, Masvingo. Certified teachers, a 1:25 teacher-to-learner ratio, and a school day built around science, sport, debate and discovery.",
  address: "30588 Lundi Drive, Rhodhene, Masvingo, Zimbabwe",
  phone: "077 389 5330",
  email: "info@juniorhighschool.ac.zw",
  website_url: "https://juniorhighschool.ac.zw",
  office_hours: "Monday to Friday, 07:30 – 16:30",
  curriculum: "Cambridge — Form 1 to A-Level",
  head_name: "Noah Marima",
  head_title: "Director",
  head_message:
    "Welcome to Junior High School, a Cambridge day and boarding school in Rhodhene, Masvingo. We believe every learner can go further than they think. Our teachers know each child by name, our classes stay at a 1:25 ratio, and our clubs — debate, public speaking, robotics and more — give learners room to lead. Whether your child is joining Form One or beginning A-Level, you will find a school that is serious about results and generous with the people behind them.",
  levels: "Form 1 – 6",
  teacher_ratio: "1:25",
  olevel_pass: "81",
  alevel_pass: "98",
  admissions_open: "1",
  admissions_year: "2027",
  facebook_url: "https://www.facebook.com/juniorhighschool1",
  instagram_url: "",
  whatsapp_number: "+263773895330",

};

async function seed(env) {
  const now = new Date().toISOString();
  const statements = [];

  for (const [key, value] of Object.entries(SETTINGS_SEED)) {
    statements.push(
      env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").bind(key, String(value)),
    );
  }

  const news = [
    {
      slug: "2025-cambridge-results",
      title: "98% at A-Level and 81% at O-Level in 2025 Cambridge results",
      category: "Results",
      excerpt:
        "Junior High's 2025 Cambridge class returned a 98% A-Level pass rate and an 81% O-Level pass rate, with four learners scoring 20 points.",
      body: "The school's 2025 Cambridge results have been released. At A-Level, learners achieved a 98% pass rate — the third A-Level sitting since the programme began in 2022, following 100% passes in 2023 and 2024. Four learners recorded straight 20 points in science and mathematics subjects, and more than ten learners secured 15 points.\n\nAt O-Level, the 2025 cohort achieved an 81% pass rate, with fifteen candidates recording five As and above.\n\nDirector Noah Marima thanked learners, teachers, parents and the wider Masvingo community, and congratulated the O-Level class of 2025. Full results are available from the school office.",
      image_url: null,
      featured: 1,
      published_at: "2026-01-23",
      views: 486,
    },
    {
      slug: "four-medals-nairobi",
      title: "Four medals at the Pan-African debate finals in Nairobi",
      category: "Achievements",
      excerpt:
        "Four Junior High teams travelled to Nairobi for the Pan-African High Schools Debate and came home with four medals.",
      body: "Junior High School sent four teams to the Pan-African High Schools Debate competitions in Nairobi in December 2025, competing in Model United Nations simulation, debate, moot court and public speaking.\n\nThe school returned with four medals. The trip followed a national competition win at Samuel Centenary earlier in the year, which qualified the club for the regional finals.\n\nDebate and public speaking patron Netsai Hove said the experience gave learners valuable exposure and sharpened their skills. The club thanked parents and the school community for supporting the fundraising dinner that made the journey possible.",
      image_url: null,
      featured: 0,
      published_at: "2025-12-15",
      views: 312,
    },
    {
      slug: "sports-day-2026",
      title: "Sports Day in pictures",
      category: "Sport",
      excerpt:
        "A perfect afternoon for friendly games — netball, football and house competition across the school grounds.",
      body: "Sports Day brought the whole school onto the courts and fields for an afternoon of friendly games.\n\nThe senior netball team opened the afternoon on the school courts, with house teams following in a round of matches that ran until the close of the school day. Football, handball and athletics events kept the sidelines busy.\n\nThank you to the sports department, the coaches and every learner who took part. More photographs from the afternoon are in the gallery.",
      image_url: "/assets/photos/netball-team.jpg",
      featured: 1,
      published_at: "2026-11-23",
      views: 214,
    },
    {
      slug: "robotics-and-ai-club",
      title: "Robotics and AI club: building, coding and competing",
      category: "Clubs",
      excerpt:
        "The MB Robotics and AI club gives learners a workshop to design robots and write the software that drives them.",
      body: "At Junior High School, the MB Robotics and AI club meets to design, build and program. Learners work in teams on robots and software projects, turning classroom science and mathematics into things that move.\n\nThe club is part of the school's wider clubs programme, which includes debate, public speaking, chess, business, toastmasters and drama.\n\nLearners interested in joining should speak to the club patron or the school office.",
      image_url: null,
      featured: 0,
      published_at: "2026-09-18",
      views: 168,
    },
    {
      slug: "national-company-of-the-year-2026",
      title: "Farm X named second runner-up at the National Company of the Year awards",
      category: "Achievements",
      excerpt:
        "Junior High's Farm X company took second runner-up honours at the 2026 National Company of the Year awards, with a US$200 prize and a recognition certificate.",
      body: "Junior High School's Farm X company was named second runner-up at the 2026 National Company of the Year awards on 15 October 2026. The team received a US$200 prize and a recognition certificate at a ceremony held at the school in Rhodhene.\n\nThe awards, run by Junior Achievement Zimbabwe, recognise learner companies that develop a product, manage their finances and present their business to a panel of judges. Teams are assessed on their enterprise, their record-keeping and the confidence of their presentation.\n\nThe recognition follows a strong year for the school's business and entrepreneurship programme, which sits alongside debate, robotics and the sciences in the clubs timetable. Learners in the programme form a company, take on roles from managing director to finance and marketing, and trade through the school year.\n\nDirector Noah Marima congratulated the Farm X team and thanked the teachers who guided the company. The certificate and cheque are displayed at the school office, and the team will share its experience with learners joining the programme in 2027.",
      image_url: "/assets/photos/award-cheque.jpg",
      featured: 1,
      published_at: "2026-10-16",
      views: 247,
    },
  ];

  for (const item of news) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO news (slug, title, category, excerpt, body, image_url, featured, published_at, views, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        item.slug,
        item.title,
        item.category,
        item.excerpt,
        item.body,
        item.image_url,
        item.featured,
        item.published_at,
        item.views,
        now,
      ),
    );
  }

  const events = [
    {
      title: "Speech and Prize Giving Day",
      starts_at: "2026-12-04T09:00",
      ends_at: "2026-12-04T13:00",
      location: "School assembly hall",
      description:
        "Prizes for academic excellence, sport and service, followed by refreshments for parents and guardians.",
      image_url: "/assets/photos/award-certificates.jpg",
    },
    {
      title: "Form One parents' meeting",
      starts_at: "2027-01-08T10:00",
      ends_at: "2027-01-08T12:00",
      location: "School assembly hall",
      description:
        "Meet the class teachers, collect the term calendar and hear about the Form One induction programme.",
      image_url: "/assets/photos/campus-learners.jpg",
    },
    {
      title: "Inter-house athletics",
      starts_at: "2027-02-20T08:00",
      ends_at: "2027-02-20T16:00",
      location: "Main sports field",
      description: "Track and field finals across all four houses. Parents are welcome; gates open at 07:30.",
      image_url: "/assets/photos/athletics-track.jpg",
    },
    {
      title: "Careers day",
      starts_at: "2027-03-12T09:00",
      ends_at: "2027-03-12T14:00",
      location: "Computer laboratory and hall",
      description:
        "Form Three and Four learners meet former learners and local employers to plan subject choices for senior school.",
      image_url: "/assets/photos/careers-day.jpg",
    },
    {
      title: "Term One closes",
      starts_at: "2027-04-02T12:30",
      ends_at: null,
      location: "School",
      description: "Reports are issued to learners at 12:30. Term Two begins on 4 May 2027.",
      image_url: "/assets/photos/netball-court.jpg",
    },
  ];

  for (const event of events) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO events (title, starts_at, ends_at, location, description, image_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(event.title, event.starts_at, event.ends_at, event.location, event.description, event.image_url, now),
    );
  }

  for (const member of LEADERSHIP_SEED) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO staff (name, role, department, bio, category, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(member.name, member.role, member.department, member.bio, member.category, member.sort_order),
    );
  }

  const albums = [
    {
      slug: "sports-day-2026",
      title: "Sports Day 2026",
      description: "Netball, football and house games from an afternoon of sport at Junior High School.",
      cover_url: "/assets/photos/netball-team.jpg",
      items: [
        {
          title: "Netball first team",
          image_url: "/assets/photos/netball-team.jpg",
          caption: "The senior netball team before the first centre pass.",
        },
        {
          title: "Under the net",
          image_url: "/assets/photos/netball-play.jpg",
          caption: "Sports Day netball on the school courts.",
        },
        {
          title: "Ready for the whistle",
          image_url: "/assets/photos/netball-pair.jpg",
          caption: "Goal keeper and goal defence, courtside.",
        },
        {
          title: "Centre court",
          image_url: "/assets/photos/netball-court.jpg",
          caption: "House teams in action during the afternoon games.",
        },
        {
          title: "The full squad",
          image_url: "/assets/photos/netball-squad.jpg",
          caption: "The squad at the end of Sports Day.",
        },
      ],
    },
    {
      slug: "awards-and-campus-2026",
      title: "Awards & campus life",
      description: "National recognition for Farm X, and a morning on the walkways of Junior High School.",
      cover_url: "/assets/photos/award-certificates.jpg",
      items: [
        {
          title: "National Company of the Year",
          image_url: "/assets/photos/award-cheque.jpg",
          caption: "Farm X with the second runner-up cheque and certificates, October 2026.",
        },
        {
          title: "Certificates and trophies",
          image_url: "/assets/photos/award-certificates.jpg",
          caption: "The team with their recognition certificate outside the classroom block.",
        },
        {
          title: "Recognition for the school",
          image_url: "/assets/photos/award-recognition.jpg",
          caption: "The school receives its recognition certificate at the awards ceremony.",
        },
        {
          title: "Between lessons",
          image_url: "/assets/photos/campus-learners.jpg",
          caption: "Learners moving between classes along the school walkway.",
        },
      ],
    },
  ];

  for (const album of albums) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO gallery_albums (slug, title, description, cover_url, created_at) VALUES (?, ?, ?, ?, ?)`,
      ).bind(album.slug, album.title, album.description, album.cover_url, now),
    );
    for (const [index, item] of album.items.entries()) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO gallery_items (album_id, title, image_url, caption, sort_order, created_at)
           VALUES ((SELECT id FROM gallery_albums WHERE slug = ?), ?, ?, ?, ?, ?)`,
        ).bind(album.slug, item.title, item.image_url, item.caption, index + 1, now),
      );
    }
  }

  const testimonials = [
    {
      name: "Noah Marima",
      role: "Director — on the 2025 A-Level results",
      quote:
        "We are happy to announce the spectacular success of our A-Level students. Their dedication and hard work have truly paid off, culminating in an outstanding 98% pass rate — including four students with 20 straight points.",
      rating: 5,
    },
    {
      name: "Noah Marima",
      role: "Director — on the 2025 O-Level results",
      quote:
        "We congratulate our O-Level class of 2025. Fifteen candidates recorded five As and above, and the results reflect the hard work of learners, the dedication of teachers and the support of parents.",
      rating: 5,
    },
    {
      name: "Netsai Hove",
      role: "Debate club patron — on Nairobi 2025",
      quote:
        "The experience was good, we learnt a lot. It was great exposure for our learners to participate in such a prestigious event, and their skills were sharpened.",
      rating: 5,
    },
  ];

  for (const item of testimonials) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO testimonials (name, role, quote, rating, published, created_at) VALUES (?, ?, ?, ?, 1, ?)`,
      ).bind(item.name, item.role, item.quote, item.rating, now),
    );
  }

  const faqs = [
    {
      question: "Which curriculum does the school follow?",
      answer:
        "Junior High School is a Cambridge school. Learners follow the Cambridge lower secondary programme in Forms One and Two, Cambridge IGCSE in Forms Three and Four, and Cambridge AS and A-Level in Lower and Upper Sixth.",
      category: "Academics",
      sort_order: 1,
    },
    {
      question: "Is Junior High a day school or a boarding school?",
      answer:
        "Both. Junior High School is a private day and boarding school in the low-density suburb of Rhodhene, Masvingo. Day scholars travel in from around the city, and boarding places are available for learners who need them.",
      category: "Admissions",
      sort_order: 2,
    },
    {
      question: "How do I apply for a place?",
      answer:
        "Start an application online through this website, or collect a form from the school office at 30588 Lundi Drive, Rhodhene. Bring the learner's birth certificate, the most recent school report, a transfer letter where applicable, two passport photographs and any results slip.",
      category: "Admissions",
      sort_order: 3,
    },
    {
      question: "When should we apply?",
      answer:
        "Applications for the January intake are considered as they arrive and places are confirmed once the documents are complete. Families are encouraged to apply early, particularly for Form One and Lower Sixth, where demand is highest.",
      category: "Admissions",
      sort_order: 4,
    },
    {
      question: "Can my child transfer in during the year?",
      answer:
        "Yes, where space allows. Transfers are considered at the start of each term. Learners joining an examination class are advised to do so before registration deadlines, and the office will confirm the latest date when you enquire.",
      category: "Admissions",
      sort_order: 5,
    },
    {
      question: "How are school fees paid?",
      answer:
        "Fees are billed termly and paid at the bursar's office by bank transfer or cash. A receipt is issued for every payment, and termly statements are sent home with learners.",
      category: "Fees",
      sort_order: 6,
    },
    {
      question: "What time does the school day start and end?",
      answer:
        "The school day runs from 07:30 to 16:30 on weekdays. Sport, clubs and supervised study continue after lessons, including debate, public speaking, robotics, chess, business, drama and the school's sports teams.",
      category: "School life",
      sort_order: 7,
    },
    {
      question: "What results has the school achieved?",
      answer:
        "In the 2025 Cambridge examinations Junior High recorded a 98% A-Level pass rate and an 81% O-Level pass rate. Four A-Level learners achieved 20 straight points and fifteen O-Level candidates recorded five As and above.",
      category: "Academics",
      sort_order: 8,
    },
    {
      question: "Which sports and clubs are available?",
      answer:
        "Sport includes football, basketball, handball, netball, swimming and tennis. Clubs include debate and public speaking, Model United Nations, moot court, chess, business, toastmasters, drama and the MB Robotics and AI club.",
      category: "School life",
      sort_order: 9,
    },
  ];

  for (const item of faqs) {
    statements.push(
      env.DB.prepare(`INSERT INTO faqs (question, answer, category, sort_order) VALUES (?, ?, ?, ?)`).bind(
        item.question,
        item.answer,
        item.category,
        item.sort_order,
      ),
    );
  }

  statements.push(
    env.DB.prepare(
      `INSERT INTO announcements (message, link_label, link_url, active, created_at) VALUES (?, ?, ?, 1, ?)`,
    ).bind("Cambridge enrolment for 2027 is open — Form One to Lower Sixth.", "Apply online", "/apply", now),
  );

  await env.DB.batch(statements);
}

/* School authorities, teachers and learner leaders shown on /leadership. */
const LEADERSHIP_SEED = [
  {
    name: "Noah Marima",
    role: "Director",
    department: "Administration",
    bio: "Leads Junior High School and its Cambridge programme from Form One to A-Level, and speaks often about the school's results and its place in the Masvingo community.",
    category: "authority",
    sort_order: 1,
  },
  {
    name: "Tendai Chikafu",
    role: "Deputy Director — Academics",
    department: "Administration",
    bio: "Oversees teaching, timetabling and examinations from Form One to Upper Sixth, and chairs the academic standards committee.",
    category: "authority",
    sort_order: 2,
  },
  {
    name: "Rudo Nyamupfukudza",
    role: "Bursar",
    department: "Finance & administration",
    bio: "Manages school fees, procurement and the day-to-day running of the office, and is the first point of contact for fee statements.",
    category: "authority",
    sort_order: 3,
  },
  {
    name: "Simbarashe Moyo",
    role: "Dean of Students",
    department: "Pastoral care",
    bio: "Responsible for discipline, guidance and the boarding houses, and works with class teachers on the welfare of every learner.",
    category: "authority",
    sort_order: 4,
  },
  {
    name: "Kudakwashe Bere",
    role: "Head of Mathematics",
    department: "Mathematics",
    bio: "Teaches Pure Mathematics and Statistics at A-Level and runs the weekly mathematics clinic for Form Three and Four.",
    category: "teacher",
    sort_order: 10,
  },
  {
    name: "Tarisai Mudzingwa",
    role: "Head of Sciences",
    department: "Sciences",
    bio: "Teaches Biology and Chemistry, and coordinates practical work in the laboratories from Form One upwards.",
    category: "teacher",
    sort_order: 11,
  },
  {
    name: "Memory Chidzonga",
    role: "Head of Languages",
    department: "Languages",
    bio: "Teaches English Language and Literature, and leads the reading programme in the school library.",
    category: "teacher",
    sort_order: 12,
  },
  {
    name: "Tafadzwa Muzenda",
    role: "Director of Sport",
    department: "Sport & co-curricular",
    bio: "Coaches the netball and athletics teams and organises inter-house competition across the four houses.",
    category: "teacher",
    sort_order: 13,
  },
  {
    name: "Netsai Hove",
    role: "Debate & Public Speaking Patron",
    department: "Clubs & societies",
    bio: "Chairs the debate and public speaking club, which won four medals at the Pan-African High Schools Debate finals in Nairobi in December 2025.",
    category: "teacher",
    sort_order: 14,
  },
  {
    name: "Tapiwa Mhuka",
    role: "Head Boy",
    department: "Upper Sixth · Sciences",
    bio: "Leads the prefect body and speaks for learners at parents' meetings and school assemblies.",
    category: "prefect",
    sort_order: 30,
  },
  {
    name: "Nyasha Dube",
    role: "Head Girl",
    department: "Upper Sixth · Commercials",
    bio: "Works with the Dean of Students on learner welfare and coordinates the school's community service days.",
    category: "prefect",
    sort_order: 31,
  },
  {
    name: "Blessing Sibanda",
    role: "Deputy Head Boy",
    department: "Lower Sixth · Sciences",
    bio: "Deputises for the Head Boy and organises the morning assembly rota.",
    category: "prefect",
    sort_order: 32,
  },
  {
    name: "Chiedza Mutasa",
    role: "Deputy Head Girl",
    department: "Lower Sixth · Arts",
    bio: "Deputises for the Head Girl and leads the peer mentoring programme for new Form Ones.",
    category: "prefect",
    sort_order: 33,
  },
  {
    name: "Farai Chuma",
    role: "Sports Captain",
    department: "Form Four",
    bio: "Captains the football team and helps run inter-house sport with the Director of Sport.",
    category: "prefect",
    sort_order: 34,
  },
  {
    name: "Rutendo Mavhunga",
    role: "Netball Captain",
    department: "Form Four",
    bio: "Captains the senior netball side that plays in the Masvingo schools league.",
    category: "prefect",
    sort_order: 35,
  },
  {
    name: "Tanatswa Nyoni",
    role: "Debate & Public Speaking Captain",
    department: "Form Three",
    bio: "Leads the learner debate team and chairs the weekly society meeting.",
    category: "prefect",
    sort_order: 36,
  },
  {
    name: "Kudzai Zhou",
    role: "Boarding Prefect",
    department: "Upper Sixth · Sciences",
    bio: "Represents boarding learners and works with the matron on the evening study programme.",
    category: "prefect",
    sort_order: 37,
  },
];

/* Event fliers used by the seed data and by the image_url backfill below. */
const EVENT_FLIERS = {
  "Speech and Prize Giving Day": "/assets/photos/award-certificates.jpg",
  "Form One parents' meeting": "/assets/photos/campus-learners.jpg",
  "Inter-house athletics": "/assets/photos/athletics-track.jpg",
  "Careers day": "/assets/photos/careers-day.jpg",
  "Term One closes": "/assets/photos/netball-court.jpg",
};

/* Columns added after the first release. Each step is safe to run on every boot. */
async function migrate(env) {
  const { results } = await env.DB.prepare("PRAGMA table_info(events)").all();
  if (results && !results.some((column) => column.name === "image_url")) {
    await env.DB.prepare("ALTER TABLE events ADD COLUMN image_url TEXT").run();
  }

  const staffColumns = await env.DB.prepare("PRAGMA table_info(staff)").all();
  if (staffColumns.results && !staffColumns.results.some((column) => column.name === "category")) {
    await env.DB.prepare("ALTER TABLE staff ADD COLUMN category TEXT NOT NULL DEFAULT 'teacher'").run();
  }
  if (staffColumns.results && !staffColumns.results.some((column) => column.name === "photo_url")) {
    await env.DB.prepare("ALTER TABLE staff ADD COLUMN photo_url TEXT").run();
  }
  await env.DB.batch(
    LEADERSHIP_SEED.map((member) =>
      env.DB.prepare(
        `INSERT INTO staff (name, role, department, bio, category, sort_order)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM staff WHERE name = ?)`,
      ).bind(member.name, member.role, member.department, member.bio, member.category, member.sort_order, member.name),
    ),
  );
  await env.DB.prepare(
    "UPDATE staff SET category = 'authority' WHERE name = 'Noah Marima' AND category = 'teacher'",
  ).run();
  await env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?")
    .bind(Date.now() - 1000 * 60 * 60 * 24)
    .run();

  const placeholder = "/assets/photos/campus-learners.jpg";
  await env.DB.prepare("UPDATE events SET image_url = ? WHERE image_url IS NULL OR image_url = ''").bind(placeholder).run();
  const fliers = Object.entries(EVENT_FLIERS).filter(([, url]) => url !== placeholder);
  await env.DB.batch(
    fliers.map(([title, url]) =>
      env.DB.prepare("UPDATE events SET image_url = ? WHERE title = ? AND image_url = ?").bind(url, title, placeholder),
    ),
  );
}

let initPromise = null;

export function ensureDb(env) {
  if (!env.DB) return Promise.reject(new Error("Database binding DB is not configured."));
  if (initPromise) return initPromise;

  initPromise = (async () => {
    await env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql)));

    const settings = await env.DB.prepare("SELECT COUNT(*) AS count FROM settings").all();
    if (!settings.results || Number(settings.results[0].count) === 0) await seed(env);

    await migrate(env);

    const admin = await env.DB.prepare("SELECT COUNT(*) AS count FROM admins").all();
    if (!admin.results || Number(admin.results[0].count) === 0) {
      /* Set ADMIN_PASSWORD as a secret for a real deployment; the fallback only
         keeps a fresh local install usable and must be changed on first sign-in. */
      const configured = String(env.ADMIN_PASSWORD || "");
      const initial = configured.length >= 10 ? configured : "Masvingo2026";
      if (!configured) console.warn("Seeding the default portal password. Set ADMIN_PASSWORD and change it in the portal.");
      const hash = await hashPassword(initial);
      await env.DB.prepare("INSERT INTO admins (username, password_hash, role, created_at) VALUES (?, ?, 'admin', ?)")
        .bind("admin", hash, new Date().toISOString())
        .run();
    }
  })().catch((error) => {
    initPromise = null;
    throw error;
  });

  return initPromise;
}

export async function getSettings(env, keys) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const map = Object.fromEntries((results || []).map((row) => [row.key, row.value]));
  if (!keys) return map;
  return Object.fromEntries(keys.filter((key) => key in map).map((key) => [key, map[key]]));
}

export async function setSetting(env, key, value) {
  await env.DB.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  )
    .bind(key, String(value ?? ""))
    .run();
}

export async function logActivity(env, actor, action) {
  await env.DB.prepare("INSERT INTO activity (actor, action, created_at) VALUES (?, ?, ?)")
    .bind(actor || "", action, new Date().toISOString())
    .run();
}
