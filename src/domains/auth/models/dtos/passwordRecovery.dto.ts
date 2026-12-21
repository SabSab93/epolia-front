export interface IRecoveryRequestDto {
  email: string
}

export interface IResetLinkDto {
  token: string
}

export interface IResetPasswordDto extends IResetLinkDto {
  newPassword: string
}

export interface IResetAccountDto {
  email: string
}
