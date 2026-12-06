export const homeTranslations = {
  si: {
    navbar: {
      home: "මුල් පිටුව",
      about: "අප ගැන",
      courses: "ඉගෙනුම ගන්න",
      login: "ඇතුල් වන්න",
      tagline: "සංඥාවෙන් ඉගෙනුමට",
    },
    hero: {
      heading: "ආයුබෝවන්! 👋",
      descriptionLines: ["අපි එකට සංඥා භාෂාව", "ඉගෙන ගනිමු"],
      signingImageAlt: "සිංහල සංඥා භාෂාවෙන් සංඥා කරන දරුවෙක්",
    },
    showcase: {
      features: [
        {
          heading: "සංඥා පුහුණුව",
          description: "වීඩියෝ සහ සජීවී නිරූපණ සමඟ ශ්‍රී ලංකා සංඥා භාෂාව පියවරෙන් පියවර ඉගෙන ගන්න.",
          highlights: ["පියවරෙන් පියවර ඉගෙනුම", "ඔබේ වේගයට පුහුණුව"],
        },
        {
          heading: "ස්මාර්ට් ග්ලව් ආධාරකය",
          description: "අත් චලනයන් හඳුනාගෙන සර්වෝ මෝටර් මඟින් ඇඟිලි නිවැරදිව නවා පෙන්වන Smart Glove ආධාරකය.",
          highlights: ["අත් සංඥා පුහුණුව", "ස්පර්ශක ආධාරකය"],
        },
        {
          heading: "අක්ෂි බැල්ම (Eye Gaze)",
          description: "අක්ෂි බැල්ම තාක්ෂණය මඟින් ශිෂ්‍යයාගේ දෘශ්‍ය අවධානය හඳුනාගැනීම.",
          highlights: ["දෘශ්‍ය අවධානය", "අවධානය නිරීක්ෂණය"],
        },
        {
          heading: "AI කතාන්දර සහ ක්‍රීඩා",
          description: "ඔබගේ මට්ටමට ගැළපෙන AI කතාන්දර සහ ක්‍රීඩාමය ක්‍රියාකාරකම්.",
          highlights: ["පුද්ගලීකරණය කළ කතාන්දර", "අන්තර්ක්‍රියාකාරී ක්‍රීඩා"],
        },
      ],
    },
    footer: {
      quickLinks: {
        heading: "ඉක්මන් සබැඳි",
        home: "මුල් පිටුව",
        about: "අප ගැන",
        courses: "පාඨමාලා",
      },
      support: {
        heading: "සහාය",
        faq: "නිතර අසන ප්‍රශ්න",
        contact: "සම්බන්ධ වන්න",
        guide: "මාර්ගෝපදේශ",
      },
      social: {
        heading: "අප සමඟ සම්බන්ධ වන්න",
        message: "OmniSign SL සමඟ එක්වන්න.",
      },
      copyright: "© 2026 OmniSign SL. සියලුම හිමිකම් ඇවිරිණි.",
    },
  },
  en: {
    navbar: {
      home: "Home",
      about: "About",
      courses: "Learn Signs",
      login: "Sign in",
      tagline: "Learn Through Signs",
    },
    hero: {
      heading: "Welcome! 👋",
      descriptionLines: ["Let's learn sign language", "together"],
      signingImageAlt: "A child signing in Sri Lankan Sign Language",
    },
    showcase: {
      features: [
        {
          heading: "Sign Language Practice",
          description: "Learn Sri Lankan Sign Language step by step with interactive lessons.",
          highlights: ["Step-by-step", "Self-paced"],
        },
        {
          heading: "Smart Glove Support",
          description: "Motorized posture guidance and finger angle feedback.",
          highlights: ["Haptic Guidance", "Live Telemetry"],
        },
        {
          heading: "Eye Gaze Interaction",
          description: "Track visual attention and hands-free dwell selection.",
          highlights: ["Visual Attention", "Dwell Select"],
        },
        {
          heading: "AI Stories and Games",
          description: "AI tailored personalized sign stories and games.",
          highlights: ["Personalized Stories", "Gamification"],
        },
      ],
    },
    footer: {
      quickLinks: {
        heading: "Quick Links",
        home: "Home",
        about: "About",
        courses: "Courses",
      },
      support: {
        heading: "Support",
        faq: "FAQ",
        contact: "Contact",
        guide: "User Guide",
      },
      social: {
        heading: "Social Media",
        message: "Join OmniSign SL community.",
      },
      copyright: "© 2026 OmniSign SL. All rights reserved.",
    },
  },
} as const;

export type HomeHeroCopy = (typeof homeTranslations)["si"]["hero"];
export type HomeFeatureCopy = (typeof homeTranslations)["si"]["showcase"]["features"][number];