export interface IMessageDto {
  id: string
  createdAt: string
  mine: boolean
  content: string | null
  readAt?: string
}
