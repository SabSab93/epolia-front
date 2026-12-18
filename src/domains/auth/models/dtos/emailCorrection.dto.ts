export interface IEmailCorrectionInputDto {
  previousEmail: string | null
  email: string
}

export interface IEmailCorrectionDto {
  email: string
  emailVerificationSent: boolean
}
