-- Suspensão por raios, tração e controle no ar. Não toca em Instances: recebe o estado,
-- devolve força e torque. O cliente (jogador), o servidor (robôs) e os testes usam o mesmo código.
local TruckPhysics = {}

TruckPhysics.ChassisSize = Vector3.new(7, 3.4, 15)
TruckPhysics.WheelRadius = 3.2
TruckPhysics.RideHeight = 5.6
TruckPhysics.Hubs = { -- dianteira esq., dianteira dir., traseira esq., traseira dir.
	Vector3.new(-5, -1, -5.2),
	Vector3.new(5, -1, -5.2),
	Vector3.new(-5, -1, 5.2),
	Vector3.new(5, -1, 5.2),
}
local TRAVEL, SAG, LIFT = 2.6, 1.2, 2.5
TruckPhysics.Travel = TRAVEL
local R = TruckPhysics.WheelRadius
local OFFSETS = { 0, -0.65 * R, 0.65 * R }
local RAY = LIFT + TRAVEL + R

export type Hit = { position: Vector3, normal: Vector3 }
export type Raycast = (origin: Vector3, direction: Vector3) -> Hit?
export type Input = { throttle: number, steer: number, turbo: boolean, locked: boolean }
export type Stats = { speed: number, accel: number, grip: number }
export type Body = { cf: CFrame, velocity: Vector3, spin: Vector3, mass: number }
export type Result = { force: Vector3, torque: Vector3, lengths: { number }, grounded: number, steerAngle: number, forwardSpeed: number }

function TruckPhysics.inertia(mass: number): Vector3
	local s = TruckPhysics.ChassisSize
	return Vector3.new(s.Y ^ 2 + s.Z ^ 2, s.X ^ 2 + s.Z ^ 2, s.X ^ 2 + s.Y ^ 2) * (mass / 12)
end

function TruckPhysics.steerAngle(steer: number, speed: number): number
	return steer * (0.42 - 0.3 * math.clamp(math.abs(speed) / 110, 0, 1))
end

-- Quanto a suspensão está estendida (0 = toda comprimida) e o ponto de contato.
function TruckPhysics.probe(cf: CFrame, hub: Vector3, raycast: Raycast): (number, Hit?)
	local down = -cf.UpVector
	local length, contact = TRAVEL, nil :: Hit?
	for _, z in OFFSETS do
		local hit = raycast(cf:PointToWorldSpace(hub + Vector3.new(0, LIFT, z)), down * RAY)
		if hit then
			local origin = cf:PointToWorldSpace(hub + Vector3.new(0, LIFT, z))
			local l = (hit.position - origin).Magnitude - math.sqrt(R * R - z * z) - LIFT
			if l < length then
				length, contact = l, hit
			end
		end
	end
	return math.max(length, -1), contact
end

function TruckPhysics.step(body: Body, input: Input, stats: Stats, gravity: number, dt: number, raycast: Raycast): Result
	local cf, mass = body.cf, body.mass
	local up, share = cf.UpVector, mass / 4
	local forwardSpeed = body.velocity:Dot(cf.LookVector)
	local steerAngle = TruckPhysics.steerAngle(input.steer, forwardSpeed)
	local force, torque = Vector3.zero, Vector3.zero
	local grounded, normalSum = 0, Vector3.zero
	local lengths = {}

	local top = stats.speed * (if input.turbo then 1.35 else 1)
	local power = stats.accel * (if input.turbo then 1.8 else 1)
	local stiffness = share * gravity / SAG
	local damping = 1.25 * math.sqrt(stiffness * share)

	for i, hub in TruckPhysics.Hubs do
		local length, hit = TruckPhysics.probe(cf, hub, raycast)
		lengths[i] = length
		if not hit or hit.normal.Y < 0.2 then
			continue
		end
		grounded += 1
		normalSum += hit.normal

		local arm = hit.position - cf.Position
		local pointVelocity = body.velocity + body.spin:Cross(arm)
		local load = stiffness * (TRAVEL - length) - damping * pointVelocity:Dot(hit.normal)
		load = math.clamp(load, 0, share * gravity * 5)
		local spring = hit.normal * load
		force += spring
		torque += arm:Cross(spring)

		-- Rodas traseiras esterçam ao contrário, como num monster truck de verdade.
		local angle = if i <= 2 then -steerAngle else steerAngle * 0.6
		local heading = (cf * CFrame.Angles(0, angle, 0)).LookVector
		heading = (heading - hit.normal * heading:Dot(hit.normal)).Unit
		local side = heading:Cross(hit.normal)
		local along, across = pointVelocity:Dot(heading), pointVelocity:Dot(side)

		local accel
		if input.locked then
			accel = math.clamp(-along / dt * 0.25, -120, 120)
		elseif math.abs(input.throttle) < 0.05 then
			accel = -along * 0.7
		elseif input.throttle * along < -4 then
			accel = input.throttle * 95
		else
			local limit = if input.throttle > 0 then top else 45
			accel = input.throttle * power * math.clamp((1 - math.abs(along) / limit) * 2.5, -0.5, 1)
		end
		local limit = share * gravity * stats.grip
		local slide = math.clamp(-across * share * 0.22 / dt, -limit, limit)
		local tire = heading * (accel * share) + side * slide
		-- Aplica o pneu perto do centro de massa para o caminhão inclinar sem capotar na curva.
		local tireArm = arm + up * (arm:Dot(-up) * 0.8)
		force += tire
		torque += tireArm:Cross(tire)
	end

	-- Assistências, descritas como aceleração angular no espaço do caminhão.
	local spin = cf:VectorToObjectSpace(body.spin)
	local assist
	if grounded >= 2 then
		local lean = cf:VectorToObjectSpace(up:Cross(normalSum.Unit))
		assist = Vector3.new(lean.X * 14 - spin.X * 2, -spin.Y * 0.6, lean.Z * 22 - spin.Z * 3)
	else
		local pitch, yaw = -spin.X * 0.8, -spin.Y * 1.2
		local lean = if up.Y > -0.2 then cf:VectorToObjectSpace(up:Cross(Vector3.yAxis)) else Vector3.zero
		if input.throttle < -0.3 and not input.locked then
			pitch = (7.6 - spin.X) * 6
		else
			pitch += lean.X * 7 - spin.X * 1.2
		end
		if not input.locked then
			yaw -= input.steer * 7
		end
		assist = Vector3.new(pitch, yaw, lean.Z * 9 - spin.Z * 2)
	end
	torque += cf:VectorToWorldSpace(assist * TruckPhysics.inertia(mass))

	return {
		force = force,
		torque = torque,
		lengths = lengths,
		grounded = grounded,
		steerAngle = steerAngle,
		forwardSpeed = forwardSpeed,
	}
end

return TruckPhysics
