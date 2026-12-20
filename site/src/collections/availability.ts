import type { NumberField } from 'payload'

export const remainingPlaces: NumberField = {
  name: 'remainingPlaces',
  type: 'number',
  label: 'Свободных мест',
  min: 0,
  admin: {
    description:
      'Обновляйте вручную. Ноль означает, что мест нет. Если число неизвестно, оставьте поле пустым.',
    step: 1,
  },
  validate: (v) =>
    v == null || (Number.isSafeInteger(v) && v >= 0) || 'Введите целое число от нуля.',
}
