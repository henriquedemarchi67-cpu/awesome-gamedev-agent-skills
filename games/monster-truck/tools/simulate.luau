-- Testa a física do jogo contra as peças reais de World.rbxm. Rode: lune run tools/simulate
-- Só uma parte: lune run tools/simulate basico | corrida1..corrida4 | salto | mortal
-- Aproximação: o chassi só colide nos 8 cantos. O motor do Roblox faz mais que isso.
local fs = require("@lune/fs")
local roblox = require("@lune/roblox")
local lib = require("./lib")
local Vector3, CFrame = roblox.Vector3, roblox.CFrame
local Config, Course, Physics = lib.shared("Config"), lib.shared("Course"), lib.shared("TruckPhysics")
local Bot, Tricks = lib.shared("BotDriver"), lib.shared("Tricks")
local G, DT = Config.Gravity, 1 / 60

local world = roblox.deserializeModel(fs.readFile("assets/World.rbxm"))[1]
local solids = {}
for _, p in world:GetDescendants() do
	if p:IsA("BasePart") and p.CanCollide then
		local size = p.Size
		if p.Name == "Lataria" then size = Vector3.new(size.X, 1.3, size.Z) end -- carro já amassado
		local cf = p.CFrame
		if p.Name == "Lataria" then cf -= Vector3.new(0, 1.15, 0) end
		table.insert(solids, { inv = cf:Inverse(), cf = cf, half = size / 2, wedge = p.ClassName == "WedgePart", pos = cf.Position, radius = size.Magnitude / 2 })
	end
end
local near = solids
local function refresh(position)
	near = {}
	for _, s in solids do
		if (s.pos - position).Magnitude < s.radius + 30 then table.insert(near, s) end
	end
end
-- Raio contra sólidos convexos; raio que nasce dentro da peça é ignorado, como no Roblox.
local function raycast(origin, direction)
	local best, normal = 1, nil
	for _, s in near do
		local o, d = s.inv * origin, s.inv:VectorToWorldSpace(direction)
		local enter, exit, n = -math.huge, math.huge, nil
		local planes = {
			{ Vector3.new(1, 0, 0), s.half.X }, { Vector3.new(-1, 0, 0), s.half.X },
			{ Vector3.new(0, 1, 0), s.half.Y }, { Vector3.new(0, -1, 0), s.half.Y },
			{ Vector3.new(0, 0, 1), s.half.Z }, { Vector3.new(0, 0, -1), s.half.Z },
		}
		if s.wedge then table.insert(planes, { Vector3.new(0, s.half.Z, -s.half.Y).Unit, 0 }) end
		for _, pl in planes do
			local dist, rate = pl[2] - pl[1]:Dot(o), pl[1]:Dot(d)
			if math.abs(rate) < 1e-9 then
				if dist < 0 then exit = -math.huge end
			elseif rate < 0 then
				if dist / rate > enter then enter, n = dist / rate, pl[1] end
			else
				exit = math.min(exit, dist / rate)
			end
		end
		if enter >= 0 and enter <= exit and enter < best then
			best, normal = enter, s.cf:VectorToWorldSpace(n)
		end
	end
	return if normal then { position = origin + direction * best, normal = normal } else nil
end

local function newBody(cf)
	local s = Physics.ChassisSize
	return { cf = cf, velocity = Vector3.zero, spin = Vector3.zero, mass = s.X * s.Y * s.Z }
end
local function tick(body, input, stats)
	refresh(body.cf.Position)
	local r = Physics.step(body, input, stats, G, DT, raycast)
	local inertia = Physics.inertia(body.mass)
	body.velocity += r.force / body.mass * DT - Vector3.new(0, G * DT, 0)
	local t = body.cf:VectorToObjectSpace(r.torque)
	body.spin += body.cf:VectorToWorldSpace(Vector3.new(t.X / inertia.X, t.Y / inertia.Y, t.Z / inertia.Z)) * DT
	-- contato dos cantos do chassi
	for x = -1, 1, 2 do for y = -1, 1, 2 do for z = -1, 1, 2 do
		local corner = body.cf:VectorToWorldSpace(Physics.ChassisSize / 2 * Vector3.new(x, y, z))
		local hit = raycast(body.cf.Position, corner)
		if hit then
			local vn = (body.velocity + body.spin:Cross(corner)):Dot(hit.normal)
			if vn < 0 then
				local a = corner:Cross(hit.normal)
				local la = body.cf:VectorToObjectSpace(a)
				local k = 1 / body.mass + la.X ^ 2 / inertia.X + la.Y ^ 2 / inertia.Y + la.Z ^ 2 / inertia.Z
				local j = -vn / k
				body.velocity += hit.normal * (j / body.mass)
				local lj = la * j
				body.spin += body.cf:VectorToWorldSpace(Vector3.new(lj.X / inertia.X, lj.Y / inertia.Y, lj.Z / inertia.Z))
			end
			body.cf += hit.normal * math.max((body.cf.Position + corner - hit.position):Dot(-hit.normal), 0) * 0.3
		end
	end end end
	local w = body.spin.Magnitude
	local rot = if w > 1e-6 then CFrame.fromAxisAngle(body.spin.Unit, w * DT) else CFrame.new()
	body.cf = CFrame.new(body.cf.Position + body.velocity * DT) * rot * (body.cf - body.cf.Position)
	return r
end

local only = require("@lune/process").args[1]
local function part(name) return only == nil or only == name end
local failures = 0
local body
local function check(ok, message)
	print((if ok then "ok    " else "FALHA ") .. message)
	if not ok then failures += 1 end
end
local function f(x) return string.format("%.1f", x) end
local function input(throttle, steer, turbo) return { throttle = throttle, steer = steer or 0, turbo = turbo or false, locked = false } end

if part("basico") then
-- 1. Parado: assenta na altura prevista
body = newBody(CFrame.new(Config.SpawnPosition))
for _ = 1, 240 do tick(body, input(0), Config.Trucks.Trovao) end
check(math.abs(body.cf.Position.Y - Physics.RideHeight) < 0.3 and body.velocity.Magnitude < 0.3, `assenta em y={f(body.cf.Position.Y)}, velocidade {f(body.velocity.Magnitude)}`)

-- 2. Curva fechada a toda velocidade não capota
body = newBody(CFrame.lookAt(Vector3.new(600, 6, 600), Vector3.new(600, 6, 0)))
local minUp = 1
for i = 1, 600 do
	tick(body, input(1, if i > 300 then (if i % 120 < 60 then 1 else -1) else 0, true), Config.Trucks.Dino)
	minUp = math.min(minUp, body.cf.UpVector.Y)
end
check(minUp > 0.8, `zigue-zague com turbo não capota: up.Y mínimo {f(minUp * 100)}%`)
body = newBody(CFrame.lookAt(Vector3.new(600, 6, 600), Vector3.new(600, 6, 0)))
for _ = 1, 120 do tick(body, input(0.4, 1), Config.Trucks.Trovao) end
check(body.cf:PointToObjectSpace(body.cf.Position + body.velocity).X ~= 0 and body.spin.Y < 0, "direção positiva vira para a direita")
for _ = 1, 240 do tick(body, input(-1), Config.Trucks.Trovao) end
check(body.velocity:Dot(body.cf.LookVector) < -15, `ré funciona ({f(body.velocity:Dot(body.cf.LookVector))} studs/s)`)

end

-- 3. Robôs completam a corrida
for index, case in { { "Trovao", 0.8, -8 }, { "Trovao", 1, 8 }, { "Tubarao", 0.9, 0 }, { "Dino", 1, 0 } } do
	if not part(`corrida{index}`) then continue end
	body = newBody(Course.pose(Course.length - 20, case[3], 7))
	local travelled, last, time, off, flipped, air = 0, Course.length - 20, 0, 0, 0, 0
	while travelled < Course.length * Config.Race.laps + 20 and time < 220 do
		local r = tick(body, Bot.input(body.cf, body.velocity:Dot(body.cf.LookVector), case[2], case[3]), Config.Trucks[case[1]])
		local d, gap = Course.project(body.cf.Position)
		travelled += (d - last + Course.length / 2) % Course.length - Course.length / 2
		last = d
		time += DT
		off = math.max(off, gap)
		if body.cf.UpVector.Y < 0.2 then flipped += DT end
		if r.grounded == 0 then air += DT end
		if flipped > 1 then print(`  capotou em d={f(d)} desvio={f(gap)} pos={body.cf.Position}`) break end
	end
	check(time < Config.Race.timeout and flipped < 1 and off < 40, `corrida {case[1]} hab. {case[2]}: {f(time)} s, desvio máx. {f(off)}, no ar {f(air)} s, capotado {f(flipped)} s`)
end

-- 4. Salto longo
if part("salto") then
for _, id in Config.TruckOrder do
	for _, turbo in { false, true } do
		body = newBody(CFrame.lookAt(Vector3.new(Config.JumpStartX, 6, Config.LaneZ), Vector3.new(0, 6, Config.LaneZ)))
		local landed, lipSpeed, clock = nil, 0, 0
		while not landed and clock < 20 do
			local r = tick(body, input(1, 0, turbo and body.cf.Position.X > -300), Config.Trucks[id])
			clock += DT
			if body.cf.Position.X < Config.JumpLipX then lipSpeed = body.velocity.Magnitude end
			if body.cf.Position.X > Config.JumpLipX + 12 and r.grounded > 0 then landed = body.cf end
		end
		local meters = if landed then (landed.Position.X - Config.JumpLipX) / 3 else 0
		for _ = 1, 120 do tick(body, input(0), Config.Trucks[id]) end
		check(landed ~= nil and body.cf.UpVector.Y > 0.8, `salto {id} turbo={turbo}: {f(meters)} m, rampa a {f(lipSpeed)}, de pé após pouso`)
	end
end

end

-- 5. Mortal: solta a ré na hora certa e pousa de pé
if part("mortal") then
local bestPoints, bestName = 0, ""
for hold = 0.5, 2.2, 0.1 do
	local c = Config.StuntCenter
	body = newBody(CFrame.lookAt(c + Vector3.new(-190, 6, -28), c + Vector3.new(0, 6, -28)))
	local tricks, air = Tricks.new(), 0
	for _ = 1, 480 do
		local r = tick(body, if air > 0 and air < hold then input(-1) else input(if air > 0 then 0 else 1, 0, true), Config.Trucks.Trovao)
		if r.grounded == 0 then air += DT end
		local points, name = tricks:update(DT, r.grounded > 0, body.cf, body.spin)
		if points and points > bestPoints then bestPoints, bestName = points, name end
	end
end
check(string.find(bestName, "Mortal") ~= nil, `melhor manobra: {bestName}, {bestPoints} pts`)
end
print(if failures == 0 then "TUDO CERTO" else `{failures} falha(s)`)
if failures > 0 then require("@lune/process").exit(1) end
