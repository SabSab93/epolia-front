export interface IStudentPresentationDto {
  description: string | null
  travelRadiusKm: number | null
}

// The API accepts a positive PostgreSQL integer.
export const maxTravelRadiusKm = 2_147_483_647

// Figma limit. The API accepts up to 2000 characters (profileDescription).
export const studentPresentationMaxLength = 350
