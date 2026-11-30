import type { Component } from 'vue'
import BookIcon from '~icons/material-symbols/menu-book'
import CategoryIcon from '~icons/material-symbols/category'
import ComputerIcon from '~icons/material-symbols/laptop-mac'
import CraftIcon from '~icons/material-symbols/brush'
import DesignIcon from '~icons/material-symbols/draw'
import DevicesIcon from '~icons/material-symbols/devices'
import DocumentIcon from '~icons/material-symbols/description'
import EventIcon from '~icons/material-symbols/event'
import MovieIcon from '~icons/material-symbols/movie'
import PaletteIcon from '~icons/material-symbols/palette'
import PhotoCameraIcon from '~icons/material-symbols/photo-camera'
import SchoolIcon from '~icons/material-symbols/school'
import TextileIcon from '~icons/material-symbols/checkroom'
import VideoCallIcon from '~icons/material-symbols/videocam'

const iconsByDomainId = new Map<string, Component>([
  // The API returns catalogue:<familyKey>. Some keys retain their original wording.
  ['catalogue:beaute-maquillage', PaletteIcon],
  ['catalogue:classement-numerique', DocumentIcon],
  ['catalogue:creation-numerique-3d', DesignIcon],
  ['catalogue:decoration-interieure', PaletteIcon],
  ['catalogue:style-vestimentaire', TextileIcon],
  ['catalogue:Couture et personnalisation textile', TextileIcon],
  ['catalogue:Écriture, lecture et langues', BookIcon],
  ['catalogue:Études, candidatures et expression orale', SchoolIcon],
  ['catalogue:Graphisme et édition personnelle', DesignIcon],
  ['catalogue:Loisirs créatifs', CraftIcon],
  ['catalogue:Organisation et événements privés', EventIcon],
  ['catalogue:Photographie et souvenirs', PhotoCameraIcon],
  ['catalogue:Vidéo et audio', MovieIcon],
  ['catalogue:Web et projets numériques personnels', ComputerIcon],

  // IDs from the catalogue before the family split and from the legacy API.
  ['catalogue:Ateliers numériques et artistiques de loisir en visio', DevicesIcon],
  ['catalogue:Audiovisuel', MovieIcon],
  ['catalogue:Cours créatifs à distance', VideoCallIcon],
  ['catalogue:Création graphique', DesignIcon],
  ['catalogue:Création textile', TextileIcon],
  ['catalogue:Déco, style et beauté', PaletteIcon],
  ['65aa6725-3216-47a7-b1c8-0dad9b38ca4f', ComputerIcon],
  ['212135bc-1485-4713-aed6-17565dd628a3', ComputerIcon],
  ['daa0e671-5f57-4b3f-bf4d-21c51d6552fa', SchoolIcon],
  ['0628ae71-869c-4b86-9982-e0d00cf0596b', SchoolIcon],
  ['a49f8e81-076c-4ffc-b3d6-4185d8f68881', DocumentIcon],
])

export function iconForServiceDomain(domainId: string) {
  return iconsByDomainId.get(domainId) ?? CategoryIcon
}
