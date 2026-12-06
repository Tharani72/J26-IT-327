import React, { createContext, useContext, useState, ReactNode } from "react";

type Language = "si" | "en";

interface HomeLanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
}

const HomeLanguageContext = createContext<HomeLanguageContextType | undefined>(undefined);

export function HomeLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("si");
  return (
    <HomeLanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </HomeLanguageContext.Provider>
  );
}

// 🟢 මෙන්න මේ 24 වන පේළිය වෙනස් කරන්න (Error එකක් throw කරන්නේ නැතිව default සිංහලෙන් වැඩ කරයි):
export function useHomeLanguage() {
  const context = useContext(HomeLanguageContext);
  if (!context) {
    return { language: "si" as Language, setLanguage: () => {} };
  }
  return context;
}