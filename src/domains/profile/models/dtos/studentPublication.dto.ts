export type StudentProfileStatusTypes = 'DRAFT' | 'VISIBLE' | 'SUSPENDED'

export interface IStudentPublicationDto {
  status: StudentProfileStatusTypes
  /** What still keeps the profile from being public, as codes from the API (`city`, `verification`…). */
  missing: string[]
}
