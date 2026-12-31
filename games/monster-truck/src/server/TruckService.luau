-- Cria, teleporta e senta o jogador no caminhão. Também dirige os robôs.
local PhysicsService = game:GetService("PhysicsService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")
local Shared = ReplicatedStorage.Shared
local Config = require(Shared.Config)
local Physics = require(Shared.TruckPhysics)
local BotDriver = require(Shared.BotDriver)

local TruckService = {}
local folder = Instance.new("Folder")
folder.Name = "Trucks"
folder.Parent = Workspace
TruckService.folder = folder

PhysicsService:RegisterCollisionGroup("Driver")
PhysicsService:CollisionGroupSetCollidable("Driver", "Default", false)
PhysicsService:CollisionGroupSetCollidable("Driver", "Driver", false)

local rayParams = RaycastParams.new()
rayParams.FilterType = Enum.RaycastFilterType.Include
rayParams.FilterDescendantsInstances = { Workspace:WaitForChild("World") }
rayParams.RespectCanCollide = true

function TruckService.raycast(origin: Vector3, direction: Vector3): Physics.Hit?
	local hit = Workspace:Raycast(origin, direction, rayParams)
	return if hit then { position = hit.Position, normal = hit.Normal } else nil
end

local owned: { [Player]: Model } = {}
local bots: { [Model]: { skill: number, side: number } } = {}

local function build(id: string, cf: CFrame, name: string): Model
	local truck = ReplicatedStorage.Trucks[id]:Clone()
	truck.Name = name
	truck:SetAttribute("Truck", id)
	truck:SetAttribute("Warp", 0)
	truck:PivotTo(cf)
	return truck
end

function TruckService.get(player: Player): Model?
	local truck = owned[player]
	return if truck and truck.Parent and truck.PrimaryPart then truck else nil
end

function TruckService.seat(player: Player)
	local truck, character = TruckService.get(player), player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not truck or not character or not humanoid or humanoid.Health <= 0 or not character:FindFirstChild("HumanoidRootPart") then
		return
	end
	local seat = truck:FindFirstChild("Assento") :: VehicleSeat
	if humanoid.SeatPart == seat then
		return
	end
	for _, item in character:GetDescendants() do
		if item:IsA("BasePart") then
			item.CollisionGroup = "Driver"
			item.Massless = true
		end
	end
	seat:Sit(humanoid)
	if truck.PrimaryPart and truck.PrimaryPart:CanSetNetworkOwnership() then
		truck.PrimaryPart:SetNetworkOwner(player)
	end
end

function TruckService.spawn(player: Player, id: string, cf: CFrame)
	local old = owned[player]
	if old then
		old:Destroy()
	end
	local truck = build(id, cf, player.DisplayName)
	truck:SetAttribute("Owner", player.UserId)
	owned[player] = truck
	truck.Parent = folder
	TruckService.seat(player)
end

function TruckService.remove(player: Player)
	if owned[player] then
		owned[player]:Destroy()
		owned[player] = nil
	end
end

-- O servidor assume a física por um instante para o teleporte não ser desfeito pelo cliente.
function TruckService.warp(truck: Model, cf: CFrame, player: Player?)
	local chassis = truck.PrimaryPart
	if not chassis then
		return
	end
	local warp = (truck:GetAttribute("Warp") or 0) + 1
	truck:SetAttribute("Warp", warp)
	chassis:SetNetworkOwner(nil)
	truck:PivotTo(cf)
	chassis.AssemblyLinearVelocity = Vector3.zero
	chassis.AssemblyAngularVelocity = Vector3.zero
	if player then
		task.delay(0.15, function()
			if truck.Parent and player.Parent and truck:GetAttribute("Warp") == warp then
				chassis:SetNetworkOwner(player)
			end
		end)
	end
end

function TruckService.spawnBot(id: string, cf: CFrame, name: string, skill: number, side: number): Model
	local truck = build(id, cf, name)
	truck:SetAttribute("Bot", true)
	truck.Parent = folder
	truck.PrimaryPart:SetNetworkOwner(nil)
	bots[truck] = { skill = skill, side = side }
	return truck
end

function TruckService.removeBot(truck: Model)
	bots[truck] = nil
	truck:Destroy()
end

RunService.PreSimulation:Connect(function(dt)
	dt = math.min(dt, 1 / 30)
	for truck, brain in bots do
		local chassis = truck.PrimaryPart
		if not chassis then
			bots[truck] = nil
			continue
		end
		local cf, velocity = chassis.CFrame, chassis.AssemblyLinearVelocity
		local input: Physics.Input
		if truck:GetAttribute("Locked") then
			input = { throttle = 0, steer = 0, turbo = false, locked = true }
		else
			input = BotDriver.input(cf, velocity:Dot(cf.LookVector), brain.skill, brain.side)
		end
		local body = { cf = cf, velocity = velocity, spin = chassis.AssemblyAngularVelocity, mass = chassis.AssemblyMass }
		local result = Physics.step(body, input, Config.Trucks[truck:GetAttribute("Truck")], Workspace.Gravity, dt, TruckService.raycast)
		chassis:ApplyImpulse(result.force * dt)
		chassis:ApplyAngularImpulse(result.torque * dt)
	end
end)

return TruckService
