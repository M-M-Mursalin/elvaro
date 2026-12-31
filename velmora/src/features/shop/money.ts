export const taka = (n: number, lang: string) => `৳${(n / 100).toLocaleString(lang === "bn" ? "bn-BD" : "en-BD")}`;
