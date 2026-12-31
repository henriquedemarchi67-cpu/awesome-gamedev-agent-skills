-- Física do próprio caminhão, rodas animadas de todos, câmera, turbo e efeitos.
local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local Workspace = game:GetService("Workspace")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Physics = require(Shared:WaitForChild("TruckPhysics"))
local Action = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Action")

local player = Players.LocalPlayer
local world = Workspace:WaitForChild("World")
local trucks = Workspace:WaitForChild("Trucks")


local rayParams = RaycastParams.new()
rayParams.FilterType = Enum.RaycastFilterType.Include
rayParams.FilterDescendantsInstances = { world }
rayParams.RespectCanCollide = true
local function raycast(origin: Vector3, direction: Vector3): Physics.Hit?
	local hit = Workspace:Raycast(origin, direction, rayParams)
	return if hit then { position = hit.Position, normal = hit.Normal } else nil
end

---------------------------------------------------------------- controles
local turboHeld, fuel, turboOn = false, 100, false
ContextActionService:BindActionAtPriority("Turbo", function(_, state)
	turboHeld = state == Enum.UserInputState.Begin
	return Enum.ContextActionResult.Sink
end, true, 3000, Enum.KeyCode.Space, Enum.KeyCode.LeftShift, Enum.KeyCode.ButtonA)
ContextActionService:BindActionAtPriority("Desvirar", function(_, state)
	if state == Enum.UserInputState.Begin then
		Action:FireServer("reset")
	end
	return Enum.ContextActionResult.Sink
end, true, 3000, Enum.KeyCode.R, Enum.KeyCode.ButtonY)
ContextActionService:SetTitle("Turbo", "TURBO")
ContextActionService:SetTitle("Desvirar", "Virar")
ContextActionService:SetPosition("Turbo", UDim2.new(1, -105, 1, -110))
ContextActionService:SetPosition("Desvirar", UDim2.new(1, -170, 1, -65))

local function setupCharacter(character: Model)
	local humanoid = character:WaitForChild("Humanoid") :: Humanoid
	humanoid:SetStateEnabled(Enum.HumanoidStateType.Jumping, false) -- pular não ejeta do banco
end
player.CharacterAdded:Connect(setupCharacter)
if player.Character then
	task.spawn(setupCharacter, player.Character)
end

---------------------------------------------------------------- som
local function sound(name: string, looped: boolean): Sound
	local s = Instance.new("Sound")
	s.Name = name
	s.SoundId = Config.Sounds[name]
	s.Looped = looped
	s.Volume = if looped then 0.25 else 0.6
	s.Parent = SoundService
	return s
end
local crushSound, engineSound = sound("Crush", false), sound("Engine", true)

---------------------------------------------------------------- caminhões visíveis
type View = {
	model: Model, chassis: BasePart, joints: { Weld }, lengths: { number }, roll: number, steer: number,
	dust: { ParticleEmitter }, flames: { ParticleEmitter }, pupils: { { weld: Weld, home: CFrame } }, wobble: Vector3, lastVelocity: Vector3,
}
local views: { [Model]: View } = {}
local mine: View? = nil

local function emitter(parent: Instance, position: Vector3, props: { [string]: any }): ParticleEmitter
	local at = Instance.new("Attachment")
	at.Position = position
	at.Parent = parent
	local e = Instance.new("ParticleEmitter")
	for key, value in props do
		(e :: any)[key] = value
	end
	e.Parent = at
	return e
end

local function addTruck(model: Instance)
	if not model:IsA("Model") then
		return
	end
	local chassis = model:WaitForChild("Chassis", 10) :: BasePart?
	local wheels, body = model:WaitForChild("Rodas", 10), model:WaitForChild("Carroceria", 10)
	if not chassis or not wheels or not body then
		return
	end
	local joints, dust, flames, pupils = {}, {}, {}, {}
	for i, hub in Physics.Hubs do
		joints[i] = wheels:WaitForChild("Roda" .. i):WaitForChild("Junta") :: Weld
		if i > 2 then
			table.insert(dust, emitter(chassis, hub - Vector3.new(0, 4, 0), {
				Texture = "rbxasset://textures/particles/smoke_main.dds", Color = ColorSequence.new(Color3.fromRGB(222, 190, 146)),
				Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 2), NumberSequenceKeypoint.new(1, 7) }),
				Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.45), NumberSequenceKeypoint.new(1, 1) }),
				Lifetime = NumberRange.new(0.5, 0.9), Rate = 0, Speed = NumberRange.new(4, 9), SpreadAngle = Vector2.new(40, 40),
				RotSpeed = NumberRange.new(-90, 90), LightInfluence = 0.8,
			}))
		end
	end
	for _, side in { -1, 1 } do
		table.insert(flames, emitter(chassis, Vector3.new(side * 2.4, 6.4, 6.4), {
			Texture = "rbxasset://textures/particles/fire_main.dds",
			Color = ColorSequence.new(Color3.fromRGB(255, 226, 120), Color3.fromRGB(240, 100, 60)),
			Size = NumberSequence.new(2.4, 0.2), Lifetime = NumberRange.new(0.15, 0.3), Rate = 70,
			Speed = NumberRange.new(12, 18), LightEmission = 0.7, Enabled = false,
		}))
	end
	for _, part in body:GetChildren() do
		local weld = part:FindFirstChildOfClass("Weld")
		if part.Name == "Pupila" and weld then
			table.insert(pupils, { weld = weld, home = weld.C0 })
		end
	end
	if not model.Parent then
		return
	end
	local view: View = {
		model = model, chassis = chassis, joints = joints, lengths = { 1.4, 1.4, 1.4, 1.4 }, roll = 0, steer = 0,
		dust = dust, flames = flames, pupils = pupils, wobble = Vector3.zero, lastVelocity = Vector3.zero,
	}
	views[model] = view
	if model:GetAttribute("Owner") == player.UserId then
		mine = view
	end
end
trucks.ChildAdded:Connect(addTruck)
trucks.ChildRemoved:Connect(function(model)
	if mine and mine.model == model then
		mine = nil
	end
	views[model :: Model] = nil
end)
for _, model in trucks:GetChildren() do
	task.spawn(addTruck, model)
end

---------------------------------------------------------------- física local
local upsideDown, grounded, shake = 0, 4, 0
RunService.PreSimulation:Connect(function(dt)
	local view = mine
	if not view or not view.chassis.Parent then
		return
	end
	dt = math.min(dt, 1 / 30)
	local chassis, model = view.chassis, view.model
	local seat = model:FindFirstChild("Assento") :: VehicleSeat?
	local locked = model:GetAttribute("Locked") == true
	local throttle = if seat then seat.ThrottleFloat else 0
	local steer = if seat then seat.SteerFloat else 0

	turboOn = turboHeld and fuel > 0 and not locked and throttle > 0.05
	fuel = math.clamp(fuel + (if turboOn then -38 else 14) * dt, 0, 100)
	if fuel <= 0 then
		turboHeld = false -- precisa soltar e apertar de novo
	end
	player:SetAttribute("Fuel", fuel)

	view.steer += (steer - view.steer) * math.min(dt * 9, 1)
	local cf, velocity = chassis.CFrame, chassis.AssemblyLinearVelocity
	local body = { cf = cf, velocity = velocity, spin = chassis.AssemblyAngularVelocity, mass = chassis.AssemblyMass }
	local input = { throttle = throttle, steer = view.steer, turbo = turboOn, locked = locked }
	local stats = Config.Trucks[model:GetAttribute("Truck")] or Config.Trucks.Trovao
	local result = Physics.step(body, input, stats, Workspace.Gravity, dt, raycast)
	chassis:ApplyImpulse(result.force * dt)
	chassis:ApplyAngularImpulse(result.torque * dt)

	if grounded == 0 and result.grounded > 0 then
		shake = math.clamp(-velocity.Y / 60, 0, 1.4)
	end
	grounded = result.grounded
	view.lengths = result.lengths
	player:SetAttribute("Speed", velocity.Magnitude)

	-- Capotou e parou: desvira sozinho.
	upsideDown = if cf.UpVector.Y < 0.3 and velocity.Magnitude < 14 then upsideDown + dt else 0
	if upsideDown > 1.3 and not locked then
		upsideDown = 0
		Action:FireServer("reset")
	end
end)

---------------------------------------------------------------- rodas, olhos e poeira
local function animate(view: View, dt: number)
	local chassis = view.chassis
	local cf, velocity = chassis.CFrame, chassis.AssemblyLinearVelocity
	local speed = velocity:Dot(cf.LookVector)
	local contact = 0
	if view ~= mine then
		local turn = -cf:VectorToObjectSpace(chassis.AssemblyAngularVelocity).Y
		view.steer = if math.abs(speed) > 5 then math.clamp(turn * 25 / speed, -1, 1) else 0
		for i, hub in Physics.Hubs do
			local target, hit = Physics.probe(cf, hub, raycast)
			view.lengths[i] += (target - view.lengths[i]) * math.min(dt * 20, 1)
			contact += if hit then 1 else 0
		end
	else
		contact = grounded
	end
	local angle = Physics.steerAngle(view.steer, speed)
	view.roll = (view.roll - speed / Physics.WheelRadius * dt) % (math.pi * 2)
	for i, hub in Physics.Hubs do
		local yaw = if i <= 2 then -angle else angle * 0.6
		view.joints[i].C0 = CFrame.new(hub - Vector3.new(0, view.lengths[i], 0)) * CFrame.Angles(0, yaw, 0) * CFrame.Angles(view.roll, 0, 0)
	end
	for _, e in view.dust do
		e.Rate = if contact > 0 then math.clamp(math.abs(speed) * 0.35, 0, 32) else 0
	end
	-- Pupilas balançam com as pancadas.
	local jolt = cf:VectorToObjectSpace(velocity - view.lastVelocity)
	view.lastVelocity = velocity
	view.wobble = (view.wobble - Vector3.new(jolt.X, jolt.Y, 0) * 0.03) * math.max(1 - dt * 7, 0)
	local w = view.wobble
	if w.Magnitude > 0.45 then
		view.wobble = w.Unit * 0.45
	end
	for _, pupil in view.pupils do
		pupil.weld.C0 = pupil.home + Vector3.new(view.wobble.X, view.wobble.Y, 0)
	end
end

---------------------------------------------------------------- câmera
local camera = Workspace.CurrentCamera
local camLook, camPosition = Vector3.new(0, 0, -1), nil :: Vector3?
local lastWarp = nil

local function moveCamera(view: View, dt: number)
	camera = Workspace.CurrentCamera
	camera.CameraType = Enum.CameraType.Scriptable
	local cf, velocity = view.chassis.CFrame, view.chassis.AssemblyLinearVelocity
	local speed = velocity.Magnitude
	-- No ar segue a direção do voo, para o mortal não girar a câmera.
	local heading = if grounded == 0 and speed > 15 then velocity else cf.LookVector
	heading *= Vector3.new(1, 0, 1)
	if heading.Magnitude > 0.2 then
		local warp = view.model:GetAttribute("Warp")
		if warp ~= lastWarp or not camPosition then
			camLook, camPosition, lastWarp = (cf.LookVector * Vector3.new(1, 0, 1)).Unit, nil, warp
		else
			local mixed = camLook:Lerp(heading.Unit, 1 - math.exp(-5 * dt))
			camLook = if mixed.Magnitude > 0.05 then mixed.Unit else heading.Unit
		end
	end
	local focus = cf.Position + Vector3.new(0, 5, 0)
	local wanted = focus - camLook * (27 + speed * 0.05) + Vector3.new(0, 9, 0)
	local previous = camPosition or wanted
	local y = previous.Y + (wanted.Y - previous.Y) * (1 - math.exp(-9 * dt))
	local position = Vector3.new(wanted.X, y, wanted.Z)
	camPosition = position
	local hit = Workspace:Raycast(focus, position - focus, rayParams)
	if hit then
		position = hit.Position + hit.Normal
	end
	shake = math.max(shake - dt * 3.5, 0)
	local t = os.clock() * 38
	local jitter = Vector3.new(math.sin(t), math.cos(t * 1.3), 0) * shake * 0.7
	camera.CFrame = CFrame.lookAt(position, focus + camLook * 10) * CFrame.new(jitter)
	local fov = 68 + math.clamp(speed / 150, 0, 1) * 14 + (if turboOn then 6 else 0)
	camera.FieldOfView += (fov - camera.FieldOfView) * math.min(dt * 6, 1)
end

RunService:BindToRenderStep("MonsterTruck", Enum.RenderPriority.Camera.Value + 1, function(dt)
	for _, view in views do
		if view.chassis.Parent then
			animate(view, dt)
		end
	end
	local view = mine
	if view and view.chassis.Parent then
		for _, flame in view.flames do
			flame.Enabled = turboOn
		end
		moveCamera(view, dt)
		if engineSound.SoundId ~= "" then
			if not engineSound.Playing then
				engineSound:Play()
			end
			engineSound.PlaybackSpeed = 0.7 + view.chassis.AssemblyLinearVelocity.Magnitude / 110
		end
	end
end)

---------------------------------------------------------------- carros amassados
local function crushed(car: Model)
	local hull = car.PrimaryPart
	local view = mine
	if not hull or not view or (hull.Position - view.chassis.Position).Magnitude > 160 then
		return
	end
	crushSound.PlaybackSpeed = 0.7 + math.random() * 0.4
	crushSound:Play()
	if (hull.Position - view.chassis.Position).Magnitude < 20 then
		shake = math.max(shake, 0.6)
	end
	local color = (car:FindFirstChild("Corpo") :: BasePart).Color
	local puff = Instance.new("Part")
	puff.Anchored, puff.CanCollide, puff.CanQuery, puff.Transparency = true, false, false, 1
	puff.Position = hull.Position + Vector3.new(0, 1, 0)
	puff.Parent = Workspace
	local e = emitter(puff, Vector3.zero, {
		Texture = "rbxasset://textures/particles/smoke_main.dds", Color = ColorSequence.new(color, Color3.new(1, 1, 1)),
		Size = NumberSequence.new(3, 0.5), Lifetime = NumberRange.new(0.5, 0.9), Speed = NumberRange.new(14, 30),
		SpreadAngle = Vector2.new(180, 180), Acceleration = Vector3.new(0, -30, 0), Rate = 0,
	})
	e:Emit(22)
	task.delay(1.2, puff.Destroy, puff)
end
for _, car in world:WaitForChild("Carros"):GetChildren() do
	car:GetAttributeChangedSignal("Crushed"):Connect(function()
		crushed(car :: Model)
	end)
end

---------------------------------------------------------------- torcida pulando
local fans = {}
for _, fan in world:WaitForChild("Torcida"):GetChildren() do
	local phase = math.random() * 6
	for _, part in fan:GetChildren() do
		if part:IsA("BasePart") then
			table.insert(fans, { part = part, cf = part.CFrame, phase = phase })
		end
	end
end
while true do
	task.wait(1 / 20)
	if Workspace.CurrentCamera.CFrame.Position.Magnitude < 280 then
		local parts, frames, t = table.create(#fans), table.create(#fans), os.clock() * 6
		for i, fan in fans do
			parts[i] = fan.part
			frames[i] = fan.cf + Vector3.new(0, math.abs(math.sin(t + fan.phase)) * 1.1, 0)
		end
		Workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
	end
end
