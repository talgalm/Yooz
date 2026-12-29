const COMMON_MISTAKES: [RegExp, string][] = [
  [/(?<![א-ת])([ושהבלמכ]{0,3})נסיו(ן|נות|ני)(?![א-ת])/g, '$1ניסיו$2'],
  [/(?<![א-ת])([ושהבלמכ]{0,3})עירנ(ות|י|ית|יים|יות)(?![א-ת])/g, '$1ערנ$2'],
  [/(?<![א-ת])([ושהבלמכ]{0,3})דיקלו(ם|מים)(?![א-ת])/g, '$1דקלו$2'],
  [/(?<![א-ת])([וש]{0,2})נגש(ת|ים|ות)?(?![א-ת])/g, '$1ניגש$2'],
];

export function correctHebrewSpelling(text: string): string {
  return COMMON_MISTAKES.reduce((corrected, [mistake, spelling]) => corrected.replace(mistake, spelling), text);
}
