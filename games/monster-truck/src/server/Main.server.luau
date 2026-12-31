local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)
local Profile = require(script.Parent.Profile)
local TruckService = require(script.Parent.TruckService)
local RaceService = require(script.Parent.RaceService)
local ChallengeService = require(script.Parent.ChallengeService)
local Action = ReplicatedStorage.Remotes.Action
local Notify = ReplicatedStorage.Remotes.Notify

local lastAction: { [Player]: number } = {}
local lastReset: { [Player]: number } = {}

local function spawnPose(): CFrame
	local p = Config.SpawnPosition + Vector3.new(math.random(-4, 4) * 14, 0, 0)
	return CFrame.lookAt(p, p - Vector3.zAxis)
end

local function reset(player: Player)
	local truck = TruckService.get(player)
	if not truck or truck:GetAttribute("Locked") or os.clock() - (lastReset[player] or 0) < 1.5 then
		return
	end
	lastReset[player] = os.clock()
	local cf = truck:GetPivot()
	local look = cf.LookVector * Vector3.new(1, 0, 1)
	look = if look.Magnitude > 0.1 then look.Unit else -Vector3.zAxis
	local p = cf.Position
	if p.Y < -10 or math.abs(p.X) > 500 or math.abs(p.Z) > 510 then
		cf = spawnPose()
	else
		cf = CFrame.lookAt(p + Vector3.yAxis * 6, p + Vector3.yAxis * 6 + look)
	end
	TruckService.warp(truck, RaceService.resetPose(player) or ChallengeService.resetPose(player) or cf, player)
end

local function leave(player: Player)
	ChallengeService.cancel(player)
	RaceService.leave(player)
end

local actions: { [string]: (Player, string?) -> () } = {
	reset = reset,
	leave = leave,
	play = function(player, key)
		if player:GetAttribute("Activity") or not key then
			return
		end
		if key == "race" then
			RaceService.join(player)
		elseif Config.Challenges[key] then
			ChallengeService.start(player, key)
		end
	end,
	truck = function(player, id)
		if player:GetAttribute("Activity") or not id then
			return
		end
		local ok, message = Profile.pickTruck(player, id)
		Notify:FireClient(player, "toast", message)
		local current = TruckService.get(player)
		if ok and (not current or current:GetAttribute("Truck") ~= id) then
			TruckService.spawn(player, id, spawnPose())
		end
	end,
}

Action.OnServerEvent:Connect(function(player: Player, name: unknown, argument: unknown)
	local now = os.clock()
	if now - (lastAction[player] or 0) < 0.2 or not Profile.get(player) then
		return
	end
	lastAction[player] = now
	if type(name) ~= "string" or #name > 20 or (argument ~= nil and (type(argument) ~= "string" or #argument > 20)) then
		return
	end
	local action = actions[name]
	if action then
		action(player, argument :: string?)
	end
end)

local function added(player: Player)
	Profile.load(player)
	if player.Parent then
		TruckService.spawn(player, Profile.get(player).truck, spawnPose())
	end
end
Players.PlayerAdded:Connect(added)
for _, player in Players:GetPlayers() do
	task.spawn(added, player)
end
Players.PlayerRemoving:Connect(function(player)
	leave(player)
	TruckService.remove(player)
	lastAction[player], lastReset[player] = nil, nil
	Profile.release(player)
end)

-- Mantém todo mundo ao volante, inclusive depois de renascer ou cair do mapa.
while true do
	task.wait(0.5)
	for _, player in Players:GetPlayers() do
		if Profile.get(player) then
			if not TruckService.get(player) then
				leave(player)
				TruckService.spawn(player, Profile.get(player).truck, spawnPose())
			end
			TruckService.seat(player)
		end
	end
end
