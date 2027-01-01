export interface IConversationDto {
  id: string
  status: 'OPEN' | 'ACCOUNT_SUSPENDED' | 'EXCHANGES_SUSPENDED' | 'UNAVAILABLE'
  counterpart: {
    role: 'STUDENT'
    firstName: string | null
  }
}
