-- Soma tempo no ar e giros; só paga quando o caminhão pousa sobre as rodas.
local Tricks = {}
Tricks.__index = Tricks

function Tricks.new()
	return setmetatable({ air = 0, pitch = 0, yaw = 0 }, Tricks)
end

-- Devolve pontos e nome da manobra no pouso; nil enquanto nada foi concluído.
function Tricks.update(self, dt: number, grounded: boolean, cf: CFrame, spin: Vector3): (number?, string?)
	if not grounded then
		local rate = cf:VectorToObjectSpace(spin)
		self.air += dt
		self.pitch += rate.X * dt
		self.yaw += rate.Y * dt
		return nil, nil
	end
	local air, pitch, yaw = self.air, self.pitch, self.yaw
	self.air, self.pitch, self.yaw = 0, 0, 0
	if air < 0.6 then
		return nil, nil
	end
	if cf.UpVector.Y < 0.4 then
		return 0, "Capotou!"
	end
	local flips = math.floor(math.abs(pitch) / (math.pi * 2) + 0.25)
	local spins = math.floor(math.abs(yaw) / (math.pi * 2) + 0.25)
	local points = math.floor(air * 100 + flips * 700 * math.max(flips, 1) + spins * 400 * math.max(spins, 1))
	local name = "Salto"
	if flips > 0 and spins > 0 then
		name = "Mortal com giro"
	elseif flips > 0 then
		name = if flips > 1 then `Mortal x{flips}` else "Mortal"
	elseif spins > 0 then
		name = `Giro {spins * 360}`
	end
	return points, name
end

return Tricks
