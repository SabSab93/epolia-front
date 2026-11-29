export interface IServiceSpecialtySuggestionInputDto {
  domainId: string
  name: string
  description: string
}

export const specialtySuggestionLimits = {
  name: 100,
  description: 2000,
} as const
