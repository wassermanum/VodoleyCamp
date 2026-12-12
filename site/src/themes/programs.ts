// Presentation only. Adding a preset never changes the database or the order of cards.
export const themes = {
  default: {
    label: 'Основное',
    variant: 'outdoors',
    cover: 'lake',
    icon: 'compass',
    accent: 'twig',
  },
  'wizard-school': {
    label: 'Школа волшебства',
    variant: 'magic',
    cover: 'owl-study',
    icon: 'snitch',
    accent: 'hat',
  },
  cinema: { label: 'Киноклуб', variant: 'cinema', cover: 'lake', icon: 'compass', accent: 'twig' },
}
export function theme(key?: string | null) {
  return key && Object.hasOwn(themes, key) ? themes[key as keyof typeof themes] : themes.default
}
