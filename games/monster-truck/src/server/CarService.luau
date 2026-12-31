-- Carros esmagáveis: detecta rodas em cima, amassa e devolve o carro depois de alguns segundos.
local Workspace = game:GetService("Workspace")
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local Physics = require(Shared.TruckPhysics)
local TruckService = require(script.Parent.TruckService)

local CarService = {}
CarService.crushed = Instance.new("BindableEvent")
local RESPAWN = 6
local FLAT = 0.36

local cars = {}
for _, model in Workspace.World.Carros:GetChildren() do
	local parts = {}
	for _, part in model:GetChildren() do
		if part:IsA("BasePart") then
			table.insert(parts, { part = part, size = part.Size, cf = part.CFrame })
		end
	end
	table.insert(cars, { model = model, base = model.PrimaryPart.CFrame, parts = parts, flatAt = nil :: number? })
end

local function reshape(car, factor: number)
	for _, item in car.parts do
		item.part.Size = Vector3.new(item.size.X, item.size.Y * factor, item.size.Z)
		item.part.CFrame = item.cf - Vector3.new(0, item.cf.Position.Y * (1 - factor), 0)
	end
end

local function touches(car, truck: Model): boolean
	local chassis = truck.PrimaryPart
	if not chassis or (chassis.Position - car.base.Position).Magnitude > 22 then
		return false
	end
	for _, hub in Physics.Hubs do
		local wheel = chassis.CFrame:PointToWorldSpace(hub - Vector3.new(0, 1.4, 0))
		local at = car.base:PointToObjectSpace(wheel)
		if math.abs(at.X) < 5 and math.abs(at.Z) < 9.2 and at.Y < 6 then
			return true
		end
	end
	return false
end

task.spawn(function()
	while true do
		task.wait(0.05)
		local now = os.clock()
		for _, car in cars do
			if car.flatAt and now - car.flatAt < RESPAWN then
				continue
			end
			local hitter = nil
			for _, truck in TruckService.folder:GetChildren() do
				if touches(car, truck) then
					hitter = truck
					break
				end
			end
			if car.flatAt then
				if not hitter then
					car.flatAt = nil
					reshape(car, 1)
				end
			elseif hitter then
				car.flatAt = now
				reshape(car, FLAT)
				car.model:SetAttribute("Crushed", (car.model:GetAttribute("Crushed") or 0) + 1)
				local owner = hitter:GetAttribute("Owner")
				local player = owner and Players:GetPlayerByUserId(owner)
				if player then
					CarService.crushed:Fire(player)
				end
			end
		end
	end
end)

return CarService
