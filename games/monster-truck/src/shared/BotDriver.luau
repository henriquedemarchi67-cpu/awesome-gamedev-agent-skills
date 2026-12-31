-- Piloto automático: mira um ponto à frente na pista e freia conforme a curva.
local Course = require(script.Parent.Course)

local BotDriver = {}

function BotDriver.input(cf: CFrame, speed: number, skill: number, side: number)
	local here = Course.project(cf.Position)
	local ahead = Course.pose(here + 26 + math.max(speed, 0) * 0.3, side, 0).Position
	local offset = cf:PointToObjectSpace(ahead)
	local angle = math.atan2(offset.X, -offset.Z)

	-- Para cada trecho à frente: velocidade da curva mais o que dá para frear até lá.
	local target, bend = 150, 0
	for gap = 0, 150, 25 do
		local _, now = Course.at(here + gap)
		local _, later = Course.at(here + gap + 45)
		local turn = math.acos(math.clamp(now:Dot(later), -1, 1)) / 45
		bend = math.max(bend, turn)
		target = math.min(target, math.sqrt(95 / math.max(turn, 0.001) + 2 * 45 * gap))
	end
	target *= skill
	local throttle = if speed > target + 8 then -0.6 elseif speed > target then 0 else 1
	return {
		throttle = throttle,
		steer = math.clamp(angle * 2.4, -1, 1),
		turbo = skill >= 0.95 and bend < 0.004 and speed > 50,
		locked = false,
	}
end

return BotDriver
