import type { IConversationDto } from '@/domains/messaging/models/dtos/conversation.dto'

export interface IInboxConversationDto extends IConversationDto {
  preview?: { withdrawn: true } | { withdrawn: false; mine: boolean; text: string }
}
