import { layers } from 'src/client/ui/themes/skyChaser/layers'
import { theme } from 'src/client/ui/themes/skyChaser/theme'

export { theme } from 'src/client/ui/themes/skyChaser/theme'
export { layers } from 'src/client/ui/themes/skyChaser/layers'
export { enableHints, disableHints, initHints } from 'src/client/ui/themes/skyChaser/hints'
export { initPickupToasts, showComboToast, showFuelToast, showPickupToast, showScoreToast, showStrikeToast } from 'src/client/ui/themes/skyChaser/pickupToasts'
export type { PickupToastKind } from 'src/client/ui/themes/skyChaser/pickupToasts'


/**
 * skyChaser theme bundle.
 */
export const skyChaser = {
	theme,
	layers,
}
