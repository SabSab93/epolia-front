export interface IStudentPresentationDto {
  title: string | null
  description: string | null
}

// Same limits as the API (profileTitle, profileDescription).
export const studentPresentationLimits = {
  title: 100,
  description: 2000,
} as const
