-- Executa o servidor com serviços simulados e relógio virtual. Rode: lune run tools/test_server
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")
local lib = require("./lib")
local Config, Course = lib.shared("Config"), lib.shared("Course")
local Vector3, CFrame = roblox.Vector3, roblox.CFrame

local now, sleepers, ticks = 0, {}, {}
local fails = 0
local function check(ok, message)
	print((if ok then "ok    " else "FALHA ") .. message)
	if not ok then fails += 1 end
end
local function resume(co, ...)
	local ok, err = coroutine.resume(co, ...)
	if not ok then check(false, tostring(err)) end
end
local vtask = {
	wait = function(t) table.insert(sleepers, { at = now + (t or 0), co = coroutine.running() }) return coroutine.yield() end,
	spawn = function(f, ...) local co = coroutine.create(f) resume(co, ...) return co end,
	delay = function(t, f, ...) local a = { ... } table.insert(sleepers, { at = now + t, co = coroutine.create(function() f(table.unpack(a)) end) }) end,
}
local function run(seconds, each)
	local stop = now + seconds
	while now < stop do
		now += 1 / 60
		if each then each(1 / 60) end
		local due = {}
		for i = #sleepers, 1, -1 do
			if sleepers[i].at <= now then table.insert(due, table.remove(sleepers, i)) end
		end
		for _, s in due do resume(s.co, 1 / 60) end
		local list = ticks
		ticks = {}
		for _, co in list do resume(co, 1 / 60) end
	end
end
local function signal()
	local s = { fns = {} }
	function s:Connect(f) table.insert(self.fns, f) end
	function s:Fire(...) for _, f in self.fns do vtask.spawn(f, ...) end end
	function s:Wait() table.insert(ticks, coroutine.running()) return coroutine.yield() end
	return s
end
local function object(name)
	local o = { DisplayName = name, Name = name, Parent = true, attrs = {} }
	function o:SetAttribute(k, v) self.attrs[k] = v end
	function o:GetAttribute(k) return self.attrs[k] end
	return o
end
local sent = {}
local notify = { FireClient = function(_, player, kind, value) table.insert(sent, { player = player, kind = kind, value = value }) end }
local function lastResult(player)
	for i = #sent, 1, -1 do
		if sent[i].kind == "result" and sent[i].player == player then return sent[i].value end
	end
	return nil
end

local everyone = {}
local disk = {}
local storeDown = false
local services = {
	Players = { GetPlayers = function() return everyone end },
	Workspace = { GetServerTimeNow = function() return now end },
	RunService = { PostSimulation = signal(), IsStudio = function() return true end },
	ReplicatedStorage = { Shared = setmetatable({}, { __index = function(_, k) return "shared/" .. k end }), Remotes = { Notify = notify } },
	DataStoreService = { GetDataStore = function() return { UpdateAsync = function(_, key, f)
		if storeDown then error("sem rede") end
		local value = f(disk[key])
		if value ~= nil then disk[key] = value end
	end } end },
}
local closers = {}
local mocks = {}
local cache = {}
local env = {
	Vector3 = Vector3, CFrame = CFrame, task = vtask, warn = function() end,
	os = { clock = function() return now end, time = function() return math.floor(now) end },
	game = { JobId = "teste", GetService = function(_, n) return services[n] end, BindToClose = function(_, f) table.insert(closers, f) end },
	script = { Parent = setmetatable({}, { __index = function(_, k) return k end }) },
}
function env.require(name)
	local shared = string.match(name, "^shared/(.+)")
	if shared then return lib.shared(shared) end
	if mocks[name] then return mocks[name] end
	if not cache[name] then
		cache[name] = luau.load(fs.readFile(`src/server/{name}.luau`), { debugName = name, environment = env })()
	end
	return cache[name]
end

-- Caminhões simulados: robôs andam sobre a linha da pista.
local trucks, bots = {}, {}
local function truck(cf)
	local t = object("truck")
	t.PrimaryPart = { CFrame = cf, Position = cf.Position, AssemblyAngularVelocity = Vector3.zero }
	function t:GetPivot() return self.PrimaryPart.CFrame end
	return t
end
local function put(t, cf) t.PrimaryPart.CFrame = cf t.PrimaryPart.Position = cf.Position end
mocks.TruckService = {
	get = function(p) return trucks[p] end,
	warp = function(t, cf) put(t, cf) t:SetAttribute("Warp", (t:GetAttribute("Warp") or 0) + 1) end,
	spawnBot = function(_, cf, _, skill) local t = truck(cf) bots[t] = { d = -20, v = 70 * skill } return t end,
	removeBot = function(t) bots[t] = nil end,
	raycast = function(origin, direction) return if origin.Y + direction.Y <= 0 then { position = origin, normal = Vector3.yAxis } else nil end,
}
mocks.CarService = { crushed = { Event = signal() } }

local Profile, Race, Challenge = env.require("Profile"), env.require("RaceService"), env.require("ChallengeService")
local function newPlayer(name, id)
	local p = object(name)
	p.UserId = id
	table.insert(everyone, p)
	vtask.spawn(Profile.load, p)
	trucks[p] = truck(CFrame.new(Config.SpawnPosition))
	return p
end
local ana, leo = newPlayer("Ana", 1), newPlayer("Léo", 2)
local function moveBots(dt)
	for t, b in bots do
		if not t:GetAttribute("Locked") then b.d += b.v * dt put(t, Course.pose(b.d, 0, 5.6)) end
	end
end

-- Corrida com dois jogadores: Ana corre, Léo desiste
vtask.spawn(Race.join, ana)
vtask.spawn(Race.join, leo)
check(ana:GetAttribute("Activity") == "lobby", "entra na fila da corrida")
run(9)
check(ana:GetAttribute("Activity") == "race" and next(bots) ~= nil, "corrida começa com robôs no grid")
run(5)
local d = 0
Race.leave(leo)
check(leo:GetAttribute("Activity") == nil and trucks[leo]:GetAttribute("Locked") == nil, "sair da corrida libera o jogador")
run(75, function(dt) moveBots(dt) if ana:GetAttribute("Activity") then d += 90 * dt put(trucks[ana], Course.pose(d, 0, 5.6)) end end)
local r = lastResult(ana)
check(r ~= nil and r.title == "1º lugar!" and r.coins == 200, `vitória paga: {r and r.title} {r and r.detail} +{r and r.coins}`)
check(lastResult(leo) == nil, "quem saiu não recebe prêmio")
check(next(bots) == nil and ana:GetAttribute("Activity") == nil, "robôs somem e o menu volta")
check(ana:GetAttribute("Coins") == 200, "moedas creditadas uma única vez")

-- Atalho impossível: teleportar de checkpoint em checkpoint
vtask.spawn(Race.join, leo)
run(14)
local cp, clock = 2, 0
run(6, function(dt)
	clock += dt
	if clock < 0.1 then return end
	clock = 0
	put(trucks[leo], Course.pose(Course.checkpointDistance[cp] + 2, 0, 5))
	cp = cp % #Course.points + 1
end)
check(lastResult(leo) == nil and leo:GetAttribute("Activity") == nil, "corrida rápida demais é descartada")
run(3)

-- Esmaga-carros
Challenge.start(ana, "crush")
check(ana:GetAttribute("Activity") == "crush", "desafio começa")
run(6)
for _ = 1, 16 do mocks.CarService.crushed.Event:Fire(ana) end
run(62)
r = lastResult(ana)
check(r.medal == 2 and r.coins == 50 + 110 + 15, `16 carros = prata, +{r.coins}`)

-- Salto longo
Challenge.start(ana, "jump")
run(4.5)
local x = -180
run(6, function(dt)
	x += 120 * dt
	local y = if x < -90 then 5.6 + math.max(0, (x + 170) / 80 * 24) else math.max(5.6, 30 - ((x + 90) / 150) ^ 2 * 24.4)
	put(trucks[ana], CFrame.new(x, y, Config.LaneZ))
end)
r = lastResult(ana)
check(r.again == "jump" and r.medal == 2, `salto medido: {r.detail}`)

-- Manobras: um mortal completo e depois cancelar
Challenge.start(ana, "stunt")
run(4.5)
local t0 = now
run(1.6, function()
	local k = now - t0
	trucks[ana].PrimaryPart.AssemblyAngularVelocity = Vector3.new(if k < 1.2 then 2 * math.pi / 1.2 else 0, 0, 0)
	put(trucks[ana], CFrame.new(0, if k < 1.2 then 30 else 5.6, 0))
end)
check((ana:GetAttribute("Score") or 0) > 700, `mortal vale {ana:GetAttribute("Score")} pontos`)
Challenge.cancel(ana)
check(ana:GetAttribute("Activity") == nil, "desafio cancelado")

-- Garagem e salvamento
local ok, why = Profile.pickTruck(ana, "Dino")
check(not ok, `sem moedas não compra ({why})`)
Profile.addCoins(ana, 5000)
local before = ana:GetAttribute("Coins")
check(Profile.pickTruck(ana, "Dino") and ana:GetAttribute("Coins") == before - 3500, "compra desconta o preço")
check(Profile.pickTruck(ana, "Dino") and ana:GetAttribute("Coins") == before - 3500, "escolher de novo não cobra")
Profile.release(ana)
check(disk.Player_1.lock == nil and disk.Player_1.owned.Dino == true, "ficha salva e destrancada ao sair")
vtask.spawn(Profile.load, ana)
check(ana:GetAttribute("Coins") == before - 3500 and ana:GetAttribute("Truck") == "Dino", "volta com o mesmo progresso")
storeDown = true
local bia = newPlayer("Bia", 3)
storeDown = false
Profile.addCoins(bia, 10)
Profile.release(bia)
check(disk.Player_3 == nil and bia:GetAttribute("SaveOff") == true, "falha ao carregar nunca sobrescreve o salvo")

print(if fails == 0 then "TUDO CERTO" else `{fails} falha(s)`)
require("@lune/process").exit(if fails == 0 then 0 else 1)
