import { isEquipmentId } from '../constants/equipment'
import type { AppSettings, ExerciseLocation, ExerciseLocationSettings, InventorySettings } from '../types/settings'

export function normalizeExerciseLocation(value?: Partial<ExerciseLocationSettings>): ExerciseLocationSettings {
  const office = value?.office
  return {
    active: value?.active === 'office' ? 'office' : 'home',
    office: {
      inventory: {
        enabled: office?.inventory?.enabled !== false,
        items: Array.isArray(office?.inventory?.items)
          ? Array.from(new Set(office.inventory.items.filter(isEquipmentId)))
          : []
      },
      quiet: office?.quiet !== false,
      noSweat: office?.noSweat !== false,
      noFloor: office?.noFloor !== false
    }
  }
}

export function inventoryAt(settings: AppSettings, location: ExerciseLocation = settings.location?.active ?? 'home'): InventorySettings {
  return location === 'office'
    ? settings.location?.office.inventory ?? { enabled: true, items: [] }
    : settings.inventory
}
