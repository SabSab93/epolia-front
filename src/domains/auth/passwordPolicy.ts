const minPasswordLength = 8
export const maxPasswordLength = 128
export const passwordHelp = `${minPasswordLength} caractères minimum.`
export const differentPassword = 'Choisissez un mot de passe différent de l’actuel.'
export const tooLong = `Le mot de passe doit contenir au maximum ${maxPasswordLength} caractères.`

export function newPasswordError(value: string) {
  const length = Array.from(value).length
  if (length < minPasswordLength)
    return `Choisissez un mot de passe d’au moins ${minPasswordLength} caractères.`
  return length > maxPasswordLength ? tooLong : ''
}
