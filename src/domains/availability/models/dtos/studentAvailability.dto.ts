// A dated slot, as returned by the API: ISO date-times in UTC.
export interface IStudentAvailabilityDto {
  id: string
  startsAt: string
  endsAt: string
}

// Start and end of a slot to save, as instants.
export interface IAvailabilityTimes {
  startsAt: Date
  endsAt: Date
}
