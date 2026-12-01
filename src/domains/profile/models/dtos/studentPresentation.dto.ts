export interface IStudentPresentationDto {
  description: string | null
}

// Figma limit. The API accepts up to 2000 characters (profileDescription).
export const studentPresentationMaxLength = 350
