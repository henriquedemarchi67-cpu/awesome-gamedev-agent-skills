-- Geometria da pista: curva suave que passa pelos pontos de Config.TrackPoints.
local Config = require(script.Parent.Config)

local Course = {}
local STEPS = 12
local points: { Vector3 } = {}
for _, p in Config.TrackPoints do
	table.insert(points, Vector3.new(p[1], 0, p[2]))
end
local n = #points

local samples: { Vector3 } = {}
local distances: { number } = {}
local checkpointDistance: { number } = {}
local total = 0
for i = 1, n do
	local a, b = points[(i - 2) % n + 1], points[i]
	local c, d = points[i % n + 1], points[(i + 1) % n + 1]
	for s = 0, STEPS - 1 do
		local t = s / STEPS
		local p = (b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * (t * t) + (b * 3 - a - c * 3 + d) * (t * t * t)) * 0.5
		if #samples > 0 then
			total += (p - samples[#samples]).Magnitude
		end
		if s == 0 then
			checkpointDistance[i] = total
		end
		table.insert(samples, p)
		table.insert(distances, total)
	end
end
total += (samples[1] - samples[#samples]).Magnitude

Course.points = points
Course.samples = samples
Course.length = total
Course.checkpointDistance = checkpointDistance

function Course.at(distance: number): (Vector3, Vector3)
	local d = distance % total
	local low, high = 1, #samples
	while low < high do
		local mid = math.ceil((low + high) / 2)
		if distances[mid] <= d then
			low = mid
		else
			high = mid - 1
		end
	end
	local a, b = samples[low], samples[low % #samples + 1]
	local span = b - a
	return a + span * ((d - distances[low]) / span.Magnitude), span.Unit
end

-- Distância percorrida na volta para o ponto da pista mais próximo.
function Course.project(position: Vector3): (number, number)
	local flat = Vector3.new(position.X, 0, position.Z)
	local best, bestDistance = math.huge, 0
	for i, a in samples do
		local span = samples[i % #samples + 1] - a
		local t = math.clamp((flat - a):Dot(span) / span:Dot(span), 0, 1)
		local gap = (flat - (a + span * t)).Magnitude
		if gap < best then
			best, bestDistance = gap, distances[i] + span.Magnitude * t
		end
	end
	return bestDistance, best
end

function Course.pose(distance: number, side: number, height: number): CFrame
	local p, dir = Course.at(distance)
	local right = dir:Cross(Vector3.yAxis)
	local position = p + right * side + Vector3.new(0, height, 0)
	return CFrame.lookAt(position, position + dir)
end

return Course
