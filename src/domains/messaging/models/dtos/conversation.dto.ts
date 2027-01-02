export interface IConversationDto {
  updatedAt: string
  id: string
  status: 'OPEN' | 'ACCOUNT_SUSPENDED' | 'EXCHANGES_SUSPENDED' | 'UNAVAILABLE'
  counterpart: {
    role: 'STUDENT' | 'CUSTOMER'
    firstName: string | null
  }
}
