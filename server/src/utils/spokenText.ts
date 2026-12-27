const SPOKEN_FORMS: [RegExp, string][] = [
  [/״/g, '"'],
  [/׳/g, "'"],
  [/(?<![א-ת'"])([ובלמשהכ]{0,3})ת"ז(?![א-ת])/g, '$1תעודת זהות'],
  [/(?<![א-ת'"])([ובלמשהכ]{0,3})מס'(?![א-ת])/g, '$1מספר'],
  [/(?<![א-ת])ו\/או(?![א-ת])/g, 'או'],
];

export function spokenText(text: string): string {
  return SPOKEN_FORMS.reduce((spoken, [written, said]) => spoken.replace(written, said), text);
}
