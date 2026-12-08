import { engine, executeTask, Physics, Transform } from "@dcl/sdk/ecs"
import { Vector3 } from "@dcl/sdk/math"
import { getExplorerInformation } from "~system/Runtime"

/**
 * Pushes on the player. The scene's pushes were tuned on unity-explorer, and bevy's avatar answers a vertical push
 * differently, so on bevy each function here sends the push that moves the avatar the way unity-explorer does.
 * On any other explorer they send what the scene always sent.
 */
export namespace PlayerPush {

	const G         = 10   // m/s², gravity on both (the avatar's mass is 1, so an impulse is a speed)
	const PUSH_FADE = 1.5  // per second, unity-explorer fades a push's speed
	const PUSH_CAP  = 50   // m/s, unity-explorer caps a push as a vector; bevy caps it up and across apart
	const RISE_FADE = 0.55 // s, bevy fades a rising speed
	const SINK      = 1    // m/s, a glider's sink speed: glidingFallingSpeed's default on both, which the scene keeps

	// bevy doesn't tell this SDK build whether the player is gliding, so the scene takes it that they are while their
	// vertical speed is one a glider under the scene's push could have: not falling faster than GLIDER_FALL, nor
	// climbing faster than the push holds a glider at, over CLIMB_MARGIN. Past either they aren't gliding, until their
	// speed is back under GLIDER_BACK of that climb, well under where the push holds them without a glider.
	const GLIDER_FALL  = 2 * SINK // m/s
	const CLIMB_MARGIN = 2        // m/s
	const GLIDER_BACK  = 0.8

	let bevy = false
	let vy = 0 // m/s, the player's vertical speed, from their height over the last frame
	let lastY: number | undefined

	// the pushes sys_push gives on bevy
	let thrustClimb = 0 // m/s, the climb unity-explorer settles at under the thrust called this frame
	let liftSpeed   = 0 // m/s, the up part of the glider impulse being given over time; 0 when there is none
	let liftTime    = 0 // s of it given
	let gliding     = true


	// MARK: init
	export function init() {
		executeTask(async () => {
			bevy = (await getExplorerInformation({})).agent === "bevy"
		})
		engine.addSystem(sys_push)
	}


	// MARK: impulse
	/** A push at once, `strength` m/s along `direction`. */
	export function impulse(direction: Vector3, strength: number) {
		if (!bevy) {
			Physics.applyImpulseToPlayer(direction, strength)
			return
		}
		send(capped(direction, strength))
	}


	// MARK: gliderImpulse
	/** A push at once that lifts a glider as it lifts anyone else. */
	export function gliderImpulse(direction: Vector3, strength: number) {
		if (!bevy) {
			Physics.applyImpulseToPlayer(direction, strength)
			return
		}
		const push = capped(direction, strength)
		if (push.y > SINK) {
			// sys_push gives the up part
			liftSpeed = push.y
			liftTime  = 0
			push.y    = 0
		}
		send(push)
	}


	// MARK: thrust
	/** A steady push of `rate` m/s² along `direction`, over the frame `dt`. Call it every frame the push lasts. */
	export function thrust(direction: Vector3, rate: number, dt: number) {
		if (!bevy) {
			Physics.applyImpulseToPlayer(direction, rate * dt)
			return
		}
		const push = Vector3.scale(Vector3.normalize(direction), rate)
		// unity-explorer climbs steadily under a stream of upward impulses, since each one also stops the fall, and
		// settles where its fade takes as much as the stream adds. sys_push holds that climb.
		const up = push.y > 0
		if (up) thrustClimb = push.y / PUSH_FADE
		Physics.applyImpulseToPlayer(Vector3.create(push.x * dt, up ? 0 : push.y * dt, push.z * dt))
	}


	// unity-explorer caps the push's speed whole, which keeps its direction
	function capped(direction: Vector3, strength: number) {
		return Vector3.scale(Vector3.normalize(direction), Math.min(strength, PUSH_CAP))
	}

	// unity-explorer stops a fall before an upward push; bevy adds the push to the fall
	function send(push: Vector3.MutableVector3) {
		if (push.y > 0) push.y += Math.max(0, -vy)
		Physics.applyImpulseToPlayer(push)
	}


	// MARK: sys_push
	function sys_push(dt: number) {
		if (!bevy) return

		const y = Transform.getOrNull(engine.PlayerEntity)?.position.y
		if (y === undefined) return
		if (lastY !== undefined && dt > 0) vy = (y - lastY) / dt
		lastY = y

		const thrustNow = thrustClimb
		thrustClimb = 0

		// unity-explorer's glider takes an upward impulse whole and its speed fades at PUSH_FADE, so it rises until that
		// speed is down to its sink speed. bevy's glider fades an impulse within a tenth of a second, so here it climbs
		// steadily for as long, as far.
		let lift = 0
		if (liftSpeed > 0) {
			const time = Math.log(liftSpeed / SINK) / PUSH_FADE
			const rise = (liftSpeed - SINK - SINK * Math.log(liftSpeed / SINK)) / PUSH_FADE
			if (liftTime < time) lift = rise / time
			else liftSpeed = 0
		}

		const climb = thrustNow + lift
		if (climb <= 0) {
			gliding = true
			return
		}

		if (vy < -GLIDER_FALL || vy > climb + CLIMB_MARGIN) gliding = false
		else if (vy < climb * GLIDER_BACK) gliding = true

		let up: number
		if (gliding) {
			// bevy's glider climbs at (F - g) * sink / g under a steady push F
			up = (G + climb * G / SINK) * dt
			liftTime += dt
		} else {
			// without the glider bevy climbs at (F - g) * RISE_FADE
			up = thrustNow > 0 ? (G + thrustNow / RISE_FADE) * dt : 0
			if (liftSpeed > 0) {
				// and the impulse arrives at once: the speed unity-explorer's is down to by now, over the fall or rise
				up += Math.max(0, liftSpeed * Math.exp(-PUSH_FADE * liftTime) - vy)
				liftSpeed = 0
			}
		}
		Physics.applyImpulseToPlayer(Vector3.create(0, up, 0))
	}
}
