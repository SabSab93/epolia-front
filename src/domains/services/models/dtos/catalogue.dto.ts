export interface ICandidateDto {
  id: string
  label: string
  description: string
}

export interface IServiceCatalogueEntryDto extends ICandidateDto {
  family: string
  domainId?: string
}
