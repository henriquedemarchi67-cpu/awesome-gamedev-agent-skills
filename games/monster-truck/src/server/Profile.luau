-- Moedas, garagem e recordes. Cada servidor "tranca" a ficha do jogador enquanto ele está aqui.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)

local Profile = {}
local LOCK_SECONDS = 600
local session = if game.JobId ~= "" then game.JobId else "studio"
local data: { [Player]: any } = {}
local canSave: { [Player]: boolean } = {}
local saving: { [Player]: boolean } = {}
local storeOk, store = pcall(function()
	return DataStoreService:GetDataStore("MonsterTruck_v1")
end)

local function clean(raw: any)
	raw = if type(raw) == "table" then raw else {}
	local profile = { coins = 0, owned = { Trovao = true }, truck = "Trovao", best = {}, medals = {} }
	if type(raw.coins) == "number" and raw.coins == raw.coins then
		profile.coins = math.clamp(math.floor(raw.coins), 0, 1e9)
	end
	for id in Config.Trucks do
		if type(raw.owned) == "table" and raw.owned[id] == true then
			profile.owned[id] = true
		end
	end
	if type(raw.truck) == "string" and profile.owned[raw.truck] then
		profile.truck = raw.truck
	end
	for _, key in { "race", "crush", "jump", "stunt" } do
		for _, field in { "best", "medals" } do
			if type(raw[field]) == "table" and type(raw[field][key]) == "number" then
				profile[field][key] = raw[field][key]
			end
		end
	end
	return profile
end

local function publish(player: Player)
	local profile = data[player]
	if not profile then
		return
	end
	player:SetAttribute("Coins", profile.coins)
	player:SetAttribute("Truck", profile.truck)
	for id in Config.Trucks do
		player:SetAttribute("Owns_" .. id, profile.owned[id] == true)
	end
	for key, value in profile.best do
		player:SetAttribute("Best_" .. key, value)
	end
	for key, value in profile.medals do
		player:SetAttribute("Medal_" .. key, value)
	end
end

function Profile.load(player: Player)
	local loaded, raw = false, nil
	if storeOk then
		for attempt = 1, 5 do
			local locked = false
			local ok, err = pcall(function()
				store:UpdateAsync("Player_" .. player.UserId, function(old)
					locked = false
					old = if type(old) == "table" then old else {}
					local lock = old.lock
					if type(lock) == "table" and lock.id ~= session and os.time() - (lock.time or 0) < LOCK_SECONDS then
						locked = true
						return nil
					end
					old.lock = { id = session, time = os.time() }
					raw = old
					return old
				end)
			end)
			if ok and not locked then
				loaded = true
				break
			end
			if not ok then
				warn("Não consegui carregar o progresso:", err)
			end
			if game:GetService("RunService"):IsStudio() or not player.Parent then
				break
			end
			task.wait(attempt * 2)
		end
	end
	data[player] = clean(if loaded then raw else nil)
	canSave[player] = loaded
	player:SetAttribute("SaveOff", not loaded)
	publish(player)
	if not player.Parent then
		Profile.release(player)
	end
end

local function save(player: Player, release: boolean)
	local profile = data[player]
	if not profile or not canSave[player] then
		return
	end
	while saving[player] do
		task.wait()
	end
	saving[player] = true
	local copy = table.clone(profile)
	copy.lock = if release then nil else { id = session, time = os.time() }
	for attempt = 1, 3 do
		local ok, err = pcall(function()
			store:UpdateAsync("Player_" .. player.UserId, function(old)
				local lock = type(old) == "table" and old.lock
				if type(lock) ~= "table" or lock.id ~= session then
					return nil -- outro servidor assumiu a ficha
				end
				return copy
			end)
		end)
		if ok then
			break
		end
		warn("Falha ao salvar:", err)
		task.wait(attempt)
	end
	saving[player] = nil
end

function Profile.release(player: Player)
	save(player, true)
	data[player], canSave[player] = nil, nil
end

function Profile.get(player: Player)
	return data[player]
end

function Profile.addCoins(player: Player, amount: number)
	if data[player] then
		data[player].coins += math.floor(amount)
		publish(player)
	end
end

-- Compra ou escolhe um caminhão. Devolve true se ele agora é o caminhão atual.
function Profile.pickTruck(player: Player, id: string): (boolean, string)
	local profile, info = data[player], Config.Trucks[id]
	if not profile or not info then
		return false, "Caminhão desconhecido"
	end
	if not profile.owned[id] then
		if profile.coins < info.price then
			return false, `Faltam {info.price - profile.coins} moedas`
		end
		profile.coins -= info.price
		profile.owned[id] = true
	end
	profile.truck = id
	publish(player)
	return true, `{info.label} na pista!`
end

-- Guarda recorde e medalha; devolve as moedas ganhas pela medalha.
function Profile.record(player: Player, key: string, value: number, medal: number, lowerIsBetter: boolean?): (number, boolean)
	local profile = data[player]
	if not profile then
		return 0, false
	end
	local old = profile.best[key]
	local isBest = value > 0 and (old == nil or (if lowerIsBetter then value < old else value > old))
	if isBest then
		profile.best[key] = value
	end
	local coins = 0
	local previous = profile.medals[key] or 0
	for level = 1, medal do
		coins += if level > previous then Config.MedalRewards[level] else 0
	end
	if medal > 0 and coins == 0 then
		coins = math.floor(Config.MedalRewards[medal] / 4)
	end
	profile.medals[key] = math.max(previous, medal)
	publish(player)
	return coins, isBest
end

task.spawn(function()
	while true do
		task.wait(120)
		for _, player in Players:GetPlayers() do
			task.spawn(save, player, false)
		end
	end
end)

game:BindToClose(function()
	local left = 0
	for player in data do
		left += 1
		task.spawn(function()
			Profile.release(player)
			left -= 1
		end)
	end
	while left > 0 do
		task.wait()
	end
end)

return Profile
