-- Gera assets/World.rbxm e assets/Trucks.rbxm. Rode: lune run tools/build_assets
local fs = require("@lune/fs")
local roblox = require("@lune/roblox")
local serde = require("@lune/serde")
local lib = require("./lib")
local Instance, Vector3, CFrame, Color3, Enum = roblox.Instance, roblox.Vector3, roblox.CFrame, roblox.Color3, roblox.Enum
local Config, Course, Physics = lib.shared("Config"), lib.shared("Course"), lib.shared("TruckPhysics")
math.randomseed(7)

local function rgb(r, g, b) return Color3.fromRGB(r, g, b) end
local function v(x, y, z) return Vector3.new(x, y, z) end
local C = {
	grass = rgb(142, 184, 104), grass2 = rgb(158, 196, 116), dirt = rgb(196, 152, 106), dirt2 = rgb(176, 130, 88),
	sand = rgb(226, 200, 150), cream = rgb(250, 240, 220), red = rgb(228, 92, 78), blue = rgb(92, 150, 200),
	yellow = rgb(248, 200, 88), purple = rgb(150, 112, 182), dark = rgb(62, 58, 70), grey = rgb(150, 148, 156),
	trunk = rgb(134, 96, 72), leaf = rgb(104, 158, 92), leaf2 = rgb(130, 178, 96), white = rgb(255, 255, 255), orange = rgb(240, 146, 72),
}

local function folder(name, parent, class)
	local f = Instance.new(class or "Folder")
	f.Name = name
	f.Parent = parent
	return f
end
local function part(parent, name, size, cf, color, opt)
	opt = opt or {}
	local p = Instance.new(opt.wedge and "WedgePart" or "Part")
	p.Name = name
	p.Size = size
	p.CFrame = typeof(cf) == "Vector3" and CFrame.new(cf) or cf
	p.Color = color
	p.Material = Enum.Material[opt.material or "SmoothPlastic"]
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if opt.shape then p.Shape = Enum.PartType[opt.shape] end
	p.Anchored = opt.anchored ~= false
	p.CanCollide = opt.collide == true
	p.CanQuery = opt.collide == true
	p.CanTouch = false
	p.Transparency = opt.transparency or 0
	p.CastShadow = opt.shadow ~= false
	p.Parent = parent
	return p
end
local SOLID = { collide = true }
local UPRIGHT = CFrame.Angles(0, 0, math.pi / 2) -- cilindro em pé

local function text(target, message, face, color)
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId[face]
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 14
	gui.Parent = target
	local label = Instance.new("TextLabel")
	label.Size = roblox.UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.FontFace = roblox.Font.fromEnum(Enum.Font.FredokaOne)
	label.Text = message
	label.TextScaled = true
	label.TextColor3 = color or C.white
	label.Parent = gui
end

-- Rampa que sobe na direção "dir"; "base" é o centro no nível do chão.
local function ramp(parent, base, dir, length, height, width, color)
	local center = base + v(0, height / 2, 0)
	return part(parent, "Rampa", v(width, height, length), CFrame.lookAt(center, center - dir), color, { wedge = true, collide = true })
end
local function tabletop(parent, base, dir, slope, flat, height, width, color)
	ramp(parent, base - dir * (flat / 2 + slope / 2), dir, slope, height, width, color)
	ramp(parent, base + dir * (flat / 2 + slope / 2), -dir, slope, height, width, color)
	if flat > 0 then
		local c = base + v(0, height / 2, 0)
		part(parent, "Mesa", v(width, height, flat), CFrame.lookAt(c, c + dir), color, SOLID)
	end
end

local function eyes(parent, cf, size, gap, opt)
	for _, side in { -1, 1 } do
		part(parent, "Olho", v(size, size, size), cf * CFrame.new(side * gap, 0, 0), C.white, { shape = "Ball", anchored = opt, shadow = false })
		part(parent, "Pupila", v(size * 0.45, size * 0.45, size * 0.45), cf * CFrame.new(side * gap * 0.92, -size * 0.06, -size * 0.36), C.dark, { shape = "Ball", anchored = opt, shadow = false })
	end
end

---------------------------------------------------------------- MUNDO
local world = folder("World", nil, "Model")
local ground = folder("Chao", world)
part(ground, "Grama", v(1500, 20, 1500), v(0, -10, 0), C.grass, SOLID)
for _ = 1, 60 do
	local s = math.random(30, 80)
	part(ground, "Mancha", v(0.1, s, s), CFrame.new(math.random(-470, 470), 0.02, math.random(-440, 480)) * UPRIGHT, C.grass2, { shape = "Cylinder", shadow = false })
end

local track = folder("Pista", world)
local W = Config.TrackWidth
local samples = Course.samples
for i, a in samples do
	local b = samples[i % #samples + 1]
	local dir, mid = (b - a).Unit, (a + b) / 2
	local len = (b - a).Magnitude
	part(track, "Terra", v(W, 0.12, len + 0.4), CFrame.lookAt(mid + v(0, 0.1, 0), b + v(0, 0.1, 0)), C.dirt, { shadow = false })
	part(track, "Terra", v(0.12, W, W), CFrame.new(a + v(0, 0.1, 0)) * UPRIGHT, C.dirt, { shape = "Cylinder", shadow = false })
	local right = dir:Cross(Vector3.yAxis)
	for _, side in { -1, 1 } do
		local at = mid + right * side * (W / 2 + 0.6) + v(0, 0.3, 0)
		part(track, "Zebra", v(2, 0.6, len + 1.6), CFrame.lookAt(at, at + dir), i % 2 == 0 and C.red or C.cream, { shadow = false })
	end
end
local jumps = folder("Rampas", world)
for _, d in Config.TrackJumps do
	local p, dir = Course.at(d.at)
	tabletop(jumps, p, dir, d.slope, d.flat, d.height, W - 4, C.dirt2)
	for _, side in { -1, 1 } do
		local at = p + dir:Cross(Vector3.yAxis) * side * (W / 2 + 4)
		part(jumps, "Mastro", v(9, 0.7, 0.7), CFrame.new(at + v(0, 4.5, 0)) * UPRIGHT, C.cream, { shape = "Cylinder" })
		part(jumps, "Bandeira", v(0.3, 2.6, 4), at + v(0, 7.6, 2.2), C.yellow)
	end
end

-- Pórtico de largada e setas
do
	local cf = Course.pose(0, 0, 0)
	for _, side in { -1, 1 } do
		part(track, "Torre", v(5, 26, 5), cf * CFrame.new(side * (W / 2 + 6), 13, 0), C.red)
		eyes(track, cf * CFrame.new(side * (W / 2 + 6), 22, 3) * CFrame.Angles(0, math.pi, 0), 3, 1.5)
	end
	local banner = part(track, "Faixa", v(W + 17, 7, 2), cf * CFrame.new(0, 25, 0), C.dark)
	text(banner, "LARGADA", "Back", C.yellow)
	text(banner, "CHEGADA", "Front", C.yellow)
	for x = 0, 11 do
		for z = 0, 1 do
			part(track, "Xadrez", v(W / 12, 0.1, 3), cf * CFrame.new(-W / 2 + (x + 0.5) * W / 12, 0.2, z * 3), (x + z) % 2 == 0 and C.white or C.dark, { shadow = false })
		end
	end
	for i, d in Course.checkpointDistance do
		if i > 1 then
			local pose = Course.pose(d, 0, 0)
			for _, side in { -1, 1 } do
				for t = 0, 2 do
					part(track, "Pneu", v(2, 5, 5), pose * CFrame.new(side * (W / 2 + 6), 1 + t * 2, 0) * UPRIGHT, t == 1 and C.cream or C.dark, { shape = "Cylinder" })
				end
			end
		end
	end
end

-- Carros esmagáveis: "Lataria" é o volume que as rodas tocam.
local cars = folder("Carros", world)
local paint = { C.red, C.blue, C.yellow, C.purple, C.orange, C.cream, rgb(120, 190, 180) }
local function car(x, z, angle, zone)
	local m = folder("Carro", cars, "Model")
	local cf = CFrame.new(x, 0, z) * CFrame.Angles(0, angle, 0)
	local color = paint[math.random(#paint)]
	local hull = part(m, "Lataria", v(7, 3.6, 13), cf * CFrame.new(0, 1.8, 0), color, { collide = true, transparency = 1, shadow = false })
	part(m, "Corpo", v(6.6, 1.9, 13), cf * CFrame.new(0, 1.75, 0), color)
	part(m, "Cabine", v(5.6, 1.6, 6), cf * CFrame.new(0, 3.4, 0.6), rgb(70, 82, 104))
	part(m, "Teto", v(5.8, 0.4, 5.4), cf * CFrame.new(0, 4.3, 0.6), color)
	for _, sx in { -1, 1 } do
		for _, sz in { -1, 1 } do
			part(m, "Roda", v(1, 2.4, 2.4), cf * CFrame.new(sx * 3.1, 1.2, sz * 4), C.dark, { shape = "Cylinder" })
		end
	end
	eyes(m, cf * CFrame.new(0, 2.3, -6.4), 1.7, 1.9)
	m.PrimaryPart = hull
	m:SetAttribute("Zone", zone)
end
for i = 0, 9 do
	local a = i / 10 * math.pi * 2 + 0.3
	car(math.cos(a) * 120, math.sin(a) * 82, a + math.random() * 0.8, "Arena")
end
for i = -2, 2 do
	car(i * 9, 0, 0, "Arena")
	car(i * 9 + 4, -42, 0.1, "Arena")
end
for i = 0, 7 do car(Config.JumpLipX + 14 + i * 9, Config.LaneZ, 0, "Jump") end

-- Arena central
local arena = folder("Arena", world)
part(arena, "Piso", v(330, 0.12, 236), v(0, 0.08, 0), C.sand, { shadow = false })
tabletop(arena, v(-62, 0, 0), v(1, 0, 0), 30, 0, 9, 40, C.orange)
tabletop(arena, v(62, 0, 0), v(1, 0, 0), 30, 0, 9, 40, C.orange)
local crowd = folder("Torcida", world)
local function fan(cf)
	local m = folder("Torcedor", crowd, "Model")
	local color = paint[math.random(#paint)]
	local body = part(m, "Corpo", v(2.6, 3.6, 2.2), cf * CFrame.new(0, 1.8, 0), color, { shadow = false })
	part(m, "Cabeca", v(2.4, 2.4, 2.4), cf * CFrame.new(0, 4.6, 0), rgb(244, 206, 172), { shape = "Ball", shadow = false })
	eyes(m, cf * CFrame.new(0, 4.9, -0.95), 0.9, 0.5)
	m.PrimaryPart = body
end
for _, side in { -1, 1 } do
	for x = -1, 1 do
		for row = 0, 2 do
			-- Arquibancada nas laterais longas, com vãos para entrar e sair.
			local z = side * (134 + row * 6)
			part(arena, "Degrau", v(70, 3 + row * 3, 6), v(x * 105, (3 + row * 3) / 2, z), row % 2 == 0 and C.blue or C.cream, SOLID)
			for s = 0, 5 do
				if math.random() < 0.72 then
					fan(CFrame.new(x * 105 - 30 + s * 12 + math.random(-2, 2), 3 + row * 3, z) * CFrame.Angles(0, side == 1 and 0 or math.pi, 0))
				end
			end
		end
	end
end
for _, sx in { -1, 1 } do
	for _, sz in { -1, 1 } do
		local at = v(sx * 172, 0, sz * 124)
		part(arena, "Poste", v(46, 2.4, 2.4), CFrame.new(at + v(0, 23, 0)) * UPRIGHT, C.grey, { shape = "Cylinder" })
		local lamp = CFrame.lookAt(at + v(0, 47, 0), v(0, 10, 0))
		part(arena, "Refletor", v(12, 7, 1.6), lamp, C.dark)
		for k = -1, 1 do
			part(arena, "Lampada", v(3, 3, 0.6), lamp * CFrame.new(k * 3.8, 0, -0.9), rgb(255, 244, 206), { material = "Neon", shadow = false })
		end
	end
end

-- Salto longo
local jump = folder("SaltoLongo", world)
do
	local z, lip = Config.LaneZ, Config.JumpLipX
	local start = Config.JumpStartX - 20
	part(jump, "Pista", v(lip - start, 0.12, 40), v((lip + start) / 2, 0.08, z), C.dirt2, { shadow = false })
	ramp(jump, v(lip - 40, 0, z), v(1, 0, 0), 80, Config.JumpHeight, 36, C.red)
	for i = 0, 3 do
		local y = (i + 0.5) * Config.JumpHeight / 4
		local stripe = CFrame.lookAt(v(lip - 80 + (i + 0.5) * 20, y + 0.12, z), v(lip, Config.JumpHeight + 0.12, z))
		part(jump, "Seta", v(26, 0.1, 5), stripe, C.yellow, { shadow = false })
	end
	for m = 10, 100, 10 do
		local x = lip + m * 3
		part(jump, "Marca", v(1.2, 0.12, 60), v(x, 0.1, z), m % 50 == 0 and C.yellow or C.cream, { shadow = false })
		local sign = part(jump, "Placa", v(1, 7, 11), v(x, 5, z - 36), C.dark)
		text(sign, `{m} m`, "Left", C.yellow)
	end
end

-- Parque de manobras
local park = folder("Manobras", world)
do
	local c = Config.StuntCenter
	part(park, "Piso", v(420, 0.12, 130), c + v(0, 0.08, 0), C.sand, { shadow = false })
	for _, side in { -1, 1 } do
		ramp(park, c + v(side * 85, 0, -28), v(-side, 0, 0), 56, 24, 34, C.purple)
		ramp(park, c + v(side * 150, 0, 34), v(side, 0, 0), 44, 18, 34, C.blue)
	end
	tabletop(park, c + v(0, 0, 34), v(1, 0, 0), 46, 22, 16, 36, C.orange)
end

-- Cerca, árvores e morros
local scenery = folder("Cenario", world)
local X0, X1, Z0, Z1 = -490, 490, -450, 492
local function fence(a, b)
	local count = math.floor((b - a).Magnitude / 20)
	for i = 0, count - 1 do
		local p = a + (b - a) * ((i + 0.5) / count)
		part(scenery, "Cerca", v(3, 5, (b - a).Magnitude / count), CFrame.lookAt(p + v(0, 2.5, 0), b + v(0, 2.5, 0)), i % 2 == 0 and C.cream or C.red)
	end
	local mid = (a + b) / 2 + v(0, 40, 0)
	part(scenery, "Barreira", v(4, 80, (b - a).Magnitude), CFrame.lookAt(mid, b + v(0, 40, 0)), C.white, { collide = true, transparency = 1, shadow = false })
end
fence(v(X0, 0, Z0), v(X1, 0, Z0)); fence(v(X1, 0, Z0), v(X1, 0, Z1))
fence(v(X1, 0, Z1), v(X0, 0, Z1)); fence(v(X0, 0, Z1), v(X0, 0, Z0))
local function tree(p, s)
	part(scenery, "Tronco", v(8 * s, 2.4 * s, 2.4 * s), CFrame.new(p + v(0, 4 * s, 0)) * UPRIGHT, C.trunk, { shape = "Cylinder" })
	part(scenery, "Copa", v(11, 11, 11) * s, p + v(0, 11 * s, 0), C.leaf, { shape = "Ball" })
	part(scenery, "Copa", v(8, 8, 8) * s, p + v(2.5 * s, 16 * s, 1.5 * s), C.leaf2, { shape = "Ball" })
end
local planted = 0
while planted < 110 do
	local p = v(math.random(X0 + 12, X1 - 12), 0, math.random(Z0 + 10, Z1 - 10))
	local _, off = Course.project(p)
	local inArena = math.abs(p.X) < 200 and math.abs(p.Z) < 165
	local inLane = math.abs(p.Z - Config.LaneZ) < 50
	local inPark = math.abs(p.X) < 240 and math.abs(p.Z - Config.StuntCenter.Z) < 80
	if off > W / 2 + 14 and not (inArena or inLane or inPark) then
		tree(p, 0.8 + math.random() * 0.8)
		planted += 1
	end
end
for i = 0, 25 do
	local a, s = i / 26 * math.pi * 2, math.random(150, 260)
	part(scenery, "Morro", v(s, s, s), v(math.cos(a) * 690, -s * 0.22, math.sin(a) * 690), i % 2 == 0 and C.leaf or C.leaf2, { shape = "Ball", shadow = false })
end

---------------------------------------------------------------- CAMINHÕES
local trucks = folder("Trucks", nil)
local function buildTruck(id)
	local info = Config.Trucks[id]
	local m = folder(id, trucks, "Model")
	local color, L = info.color, { anchored = false }
	local chassis = part(m, "Chassis", Physics.ChassisSize, v(0, 0, 0), color, { collide = true, anchored = false, transparency = 1, shadow = false })
	chassis.CustomPhysicalProperties = roblox.PhysicalProperties.new(1, 0.15, 0.1, 100, 1)
	chassis.RootPriority = 127
	m.PrimaryPart = chassis
	local body = folder("Carroceria", m, "Model")
	local function add(name, size, cf, col, opt)
		opt = opt or {}
		opt.anchored = false
		return part(body, name, size, cf, col, opt)
	end
	local function at(x, y, z) return CFrame.new(x, y, z) end
	add("Quadro", v(4, 1, 14), at(0, -1.2, 0), C.dark)
	add("Base", v(7, 2.2, 15), at(0, 0.6, 0), color)
	add("Capo", v(6.4, 1.6, 5.4), at(0, 2.3, -4.6), color)
	add("Faixa", v(1.6, 0.1, 5.5), at(0, 3.12, -4.6), C.cream)
	add("Parabrisa", v(6, 2, 0.4), at(0, 3.9, -1.6) * CFrame.Angles(math.rad(-20), 0, 0), rgb(170, 214, 232), { transparency = 0.45 })
	for _, s in { -1, 1 } do
		add("Porta", v(0.6, 1.8, 5), at(s * 3.1, 2.4, 1), color)
		add("Cacamba", v(0.7, 1.6, 4.4), at(s * 3.1, 2.3, 5.2), color)
		add("Barra", v(0.5, 5.6, 0.5), at(s * 3, 4.4, 3.4), C.dark)
		add("BarraTeto", v(0.5, 0.5, 5.2), at(s * 3, 7, 1), C.dark)
		add("BarraFrente", v(0.5, 3.6, 0.5), at(s * 3, 5.4, -1.4) * CFrame.Angles(math.rad(12), 0, 0), C.dark)
		add("Escape", v(3.4, 0.9, 0.9), at(s * 2.4, 4.6, 6.4) * UPRIGHT, C.grey, { shape = "Cylinder" })
		add("Paralama", v(2.6, 0.7, 6), at(s * 4.2, 2.6, -5.2), color)
		add("Paralama", v(2.6, 0.7, 6), at(s * 4.2, 2.6, 5.2), color)
	end
	add("Teto", v(6.5, 0.5, 5.2), at(0, 7.4, 1), color)
	add("Traseira", v(6.6, 1.6, 0.6), at(0, 2.3, 7.2), color)
	add("Parachoque", v(7.6, 1.1, 1), at(0, 0.1, -7.8), C.grey)
	add("Boca", v(4.6, 0.9, 0.3), at(0, 1.1, -7.5), C.dark)
	for i = -2, 2 do add("Dente", v(0.7, 0.5, 0.35), at(i * 0.9, 1.3, -7.6), C.white) end
	eyes(body, at(0, 3.2, -7), 2.6, 1.7, false)
	if id == "Tubarao" then
		add("Barbatana", v(0.6, 3.6, 4), at(0, 9.4, 1), color, { wedge = true })
		add("Cauda", v(0.6, 4, 3), at(0, 4.6, 8), color, { wedge = true })
		for _, s in { -1, 1 } do add("Nadadeira", v(3, 0.5, 2.6), at(s * 5, 1, 0) * CFrame.Angles(0, 0, s * -0.4), color) end
	elseif id == "Touro" then
		for _, s in { -1, 1 } do
			add("Chifre", v(3.2, 1.1, 1.1), at(s * 4, 4.6, -5.4), C.cream, { shape = "Cylinder" })
			add("Ponta", v(2.6, 0.8, 0.8), at(s * 5.4, 5.7, -5.4) * UPRIGHT, C.cream, { shape = "Cylinder" })
		end
		add("Argola", v(1.8, 0.4, 0.4), at(0, 0.5, -8.3), C.yellow, { shape = "Cylinder" })
	elseif id == "Dino" then
		for i = 0, 3 do add("Espinho", v(0.7, 1.8, 1.4), at(0, 8.5, -1 + i * 1.4), C.yellow, { wedge = true }) end
		for i = 1, 3 do add("Rabo", v(3.4 - i * 0.7, 1.6 - i * 0.3, 2.4), at(0, 1.6 + i * 0.5, 6.8 + i * 2), color) end
	end
	local seat = Instance.new("VehicleSeat")
	seat.Name = "Assento"
	seat.Size = v(2, 0.6, 2)
	seat.CFrame = at(0, 1.9, 1.2)
	seat.Color = C.dark
	seat.HeadsUpDisplay = false
	seat.MaxSpeed = 0
	seat.Torque = 0
	seat.CanCollide = false
	seat.CanTouch = false
	seat.Parent = m

	local wheels = folder("Rodas", m, "Model")
	local r = Physics.WheelRadius
	for i, hub in Physics.Hubs do
		local center = CFrame.new(hub.X, hub.Y - 1.4, hub.Z)
		local tire = part(wheels, "Roda" .. i, v(3.2, r * 2 - 0.5, r * 2 - 0.5), center, C.dark, { shape = "Cylinder", anchored = false })
		local function wheelPart(name, size, cf, col, opt)
			opt = opt or {}
			opt.anchored = false
			local p = part(wheels, name, size, center * cf, col, opt)
			local w = Instance.new("Weld")
			w.Part0, w.Part1, w.C0 = tire, p, cf
			w.Parent = p
			p.Massless = true
		end
		wheelPart("Calota", v(3.4, 3.2, 3.2), CFrame.new(), C.cream, { shape = "Cylinder" })
		wheelPart("Miolo", v(3.6, 1.4, 1.4), CFrame.new(), color, { shape = "Cylinder" })
		for k = 0, 9 do
			wheelPart("Garra", v(3.3, 0.7, 1), CFrame.Angles(k / 10 * math.pi * 2, 0, 0) * CFrame.new(0, r - 0.3, 0), C.dark)
		end
		tire.Massless = true
		local w = Instance.new("Weld")
		w.Name = "Junta"
		w.Part0, w.Part1, w.C0 = chassis, tire, center
		w.Parent = tire
	end
	for _, p in m:GetDescendants() do
		if p:IsA("BasePart") and p ~= chassis then
			p.Massless = true
			if p.Parent ~= wheels then
				local w = Instance.new("Weld")
				w.Part0, w.Part1, w.C0 = chassis, p, p.CFrame
				w.Parent = p
			end
		end
	end
end
for _, id in Config.TruckOrder do buildTruck(id) end

fs.writeFile("assets/World.rbxm", roblox.serializeModel({ world }))
fs.writeFile("assets/Trucks.rbxm", roblox.serializeModel({ trucks }))

-- Dados da versão de navegador (web/), tirados das mesmas peças
local function round(x) return math.round(x * 1000) / 1000 end
local function record(p, group)
	local m = {}
	for i, x in { p.CFrame:GetComponents() } do m[i] = round(x) end
	local gui = p:FindFirstChildOfClass("SurfaceGui")
	return serde.encode("json", {
		k = if p.ClassName == "WedgePart" then "Wedge" elseif p.ClassName == "Part" then p.Shape.Name else "Block",
		n = p.Name, s = { round(p.Size.X), round(p.Size.Y), round(p.Size.Z) }, m = m, c = string.gsub(p.Color:ToHex(), "#", "") .. "",
		a = if p.Transparency > 0 then round(1 - p.Transparency) else nil, h = if p.CanCollide then 1 else nil, g = group,
		t = if gui then gui:FindFirstChildOfClass("TextLabel").Text else nil,
	})
end
local function export(path, root, groupOf)
	local lines = {}
	for _, p in root:GetDescendants() do
		if p:IsA("BasePart") then table.insert(lines, record(p, groupOf(p))) end
	end
	fs.writeFile(path, "[\n" .. table.concat(lines, ",\n") .. "\n]\n")
end
local groups = {}
for i, m in cars:GetChildren() do groups[m] = "car" .. i end
for i, m in crowd:GetChildren() do groups[m] = "fan" .. i end
export("web/world.json", world, function(p) return groups[p.Parent] end)
export("web/trucks.json", trucks, function(p)
	local truck = p:FindFirstAncestorOfClass("Folder") and p
	while truck.Parent ~= trucks do truck = truck.Parent end
	local wheel = nil
	if p.Parent.Name == "Rodas" then
		-- Peças da roda: grupo pela roda mais próxima
		for i, hub in Physics.Hubs do
			if (p.CFrame.Position - v(hub.X, hub.Y - 1.4, hub.Z)).Magnitude < 4.5 then wheel = i end
		end
	end
	return truck.Name .. (if wheel then ":" .. wheel else "")
end)
local cfg = { order = Config.TruckOrder, trucks = {}, race = Config.Race, challenges = Config.Challenges, medals = Config.MedalNames,
	medalRewards = Config.MedalRewards, crushCoins = Config.CrushCoins, gravity = Config.Gravity, laneZ = Config.LaneZ, jumpStart = Config.JumpStartX,
	jumpLip = Config.JumpLipX, jumpHeight = Config.JumpHeight, stuntZ = Config.StuntCenter.Z, trackWidth = Config.TrackWidth,
	length = Course.length, gates = Course.checkpointDistance, samples = {} }
for id, t in Config.Trucks do
	cfg.trucks[id] = { label = t.label, price = t.price, speed = t.speed, accel = t.accel, grip = t.grip, color = "#" .. string.gsub(t.color:ToHex(), "#", "") }
end
for i, p in Course.samples do cfg.samples[i] = { round(p.X), round(p.Z) } end
fs.writeFile("web/config.json", serde.encode("json", cfg, true))
local count = 0
for _, p in world:GetDescendants() do if p:IsA("BasePart") then count += 1 end end
print("Peças no mundo:", count, "| comprimento da pista:", math.floor(Course.length))
