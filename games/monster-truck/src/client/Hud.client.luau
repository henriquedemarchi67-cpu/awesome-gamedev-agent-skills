-- Interface: menu, placar, garagem, contagem e resultados.
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local StarterGui = game:GetService("StarterGui")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")
local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Action, Notify = Remotes:WaitForChild("Action"), Remotes:WaitForChild("Notify")
local player = Players.LocalPlayer

local INK, CREAM = Color3.fromRGB(62, 58, 70), Color3.fromRGB(250, 240, 220)
local RED, YELLOW = Color3.fromRGB(228, 92, 78), Color3.fromRGB(248, 200, 88)
local GREEN, BLUE, PURPLE = Color3.fromRGB(104, 168, 92), Color3.fromRGB(84, 146, 200), Color3.fromRGB(150, 112, 182)
local MEDALS = { [0] = INK, Color3.fromRGB(205, 140, 90), Color3.fromRGB(190, 196, 208), YELLOW }

local gui = Instance.new("ScreenGui")
gui.Name = "MonsterHud"
gui.ResetOnSpawn = false
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = player:WaitForChild("PlayerGui")
local scales: { UIScale } = {}

local function make(class: string, parent: Instance, props: { [string]: any }): any
	local item = Instance.new(class) :: any
	for key, value in props do
		item[key] = value
	end
	item.Parent = parent
	return item
end
local function panel(parent, name, size, position, anchor, color)
	local f = make("Frame", parent, { Name = name, Size = size, Position = position, AnchorPoint = anchor, BackgroundColor3 = color, BorderSizePixel = 0 })
	make("UICorner", f, { CornerRadius = UDim.new(0, 14) })
	return f
end
local function label(parent, name, text, size, position, props)
	local base = {
		Name = name, Text = text, Size = size, Position = position, BackgroundTransparency = 1, Font = Enum.Font.FredokaOne,
		TextColor3 = CREAM, TextScaled = true,
	}
	for key, value in props or {} do
		base[key] = value
	end
	return make("TextLabel", parent, base)
end
local function button(parent, name, text, size, color, callback)
	local b = make("TextButton", parent, {
		Name = name, Text = text, Size = size, BackgroundColor3 = color, Font = Enum.Font.FredokaOne, TextColor3 = Color3.new(1, 1, 1),
		TextSize = 21, AutoButtonColor = true, BorderSizePixel = 0,
	})
	make("UICorner", b, { CornerRadius = UDim.new(0, 12) })
	make("UIStroke", b, { Color = INK, Thickness = 2.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
	make("UIStroke", b, { Color = INK, Thickness = 1.5 })
	b.Activated:Connect(callback)
	return b
end
local function scaled(frame)
	table.insert(scales, make("UIScale", frame, {}))
	return frame
end
local function fit()
	local size = Workspace.CurrentCamera.ViewportSize
	local scale = math.clamp(math.min(size.X / 1000, size.Y / 620), 0.55, 1.35)
	for _, item in scales do
		item.Scale = scale
	end
end

-- Menu lateral
local menu = scaled(make("Frame", gui, { Name = "Menu", Size = UDim2.fromOffset(190, 330), Position = UDim2.new(0, 14, 0.42, 0), AnchorPoint = Vector2.new(0, 0.5), BackgroundTransparency = 1 }))
make("UIListLayout", menu, { Padding = UDim.new(0, 9), SortOrder = Enum.SortOrder.LayoutOrder })
local garage
local function play(key: string)
	return function()
		Action:FireServer("play", key)
	end
end
for i, entry in {
	{ "Corrida", RED, play("race") }, { "Esmaga-Carros", YELLOW, play("crush") }, { "Salto Longo", BLUE, play("jump") },
	{ "Manobras", PURPLE, play("stunt") }, { "Garagem", GREEN, function() garage.Visible = true end },
} do
	button(menu, entry[1], entry[1], UDim2.fromOffset(190, 52), entry[2], entry[3]).LayoutOrder = i
end

-- Moedas
local coins = scaled(panel(gui, "Moedas", UDim2.fromOffset(170, 44), UDim2.new(1, -14, 0, 12), Vector2.new(1, 0), INK))
local coinText = label(coins, "Valor", "0", UDim2.new(1, -56, 1, -14), UDim2.fromOffset(48, 7), { TextXAlignment = Enum.TextXAlignment.Left, TextColor3 = YELLOW })
local coinIcon = panel(coins, "Icone", UDim2.fromOffset(26, 26), UDim2.new(0, 12, 0.5, 0), Vector2.new(0, 0.5), YELLOW)
coinIcon.UICorner.CornerRadius = UDim.new(1, 0)
local unsaved = scaled(label(gui, "SemSalvar", "Progresso não está sendo salvo", UDim2.fromOffset(230, 18), UDim2.new(1, -14, 0, 74), { AnchorPoint = Vector2.new(1, 0), Visible = false, TextColor3 = INK }))

-- Placar da atividade
local board = scaled(panel(gui, "Placar", UDim2.fromOffset(330, 78), UDim2.new(0.5, 0, 0, 10), Vector2.new(0.5, 0), INK))
local boardTitle = label(board, "Titulo", "", UDim2.new(1, -24, 0, 22), UDim2.fromOffset(12, 7), { TextColor3 = YELLOW })
local boardLeft = label(board, "Pontos", "", UDim2.new(0.6, -16, 0, 36), UDim2.fromOffset(12, 33), { TextXAlignment = Enum.TextXAlignment.Left })
local boardTime = label(board, "Tempo", "", UDim2.new(0.4, -16, 0, 36), UDim2.new(0.6, 4, 0, 33), { TextXAlignment = Enum.TextXAlignment.Right })
local quit = button(board, "Sair", "Sair", UDim2.fromOffset(80, 32), RED, function()
	Action:FireServer("leave")
end)
quit.Position = UDim2.new(0.5, -40, 1, 8)
quit.TextSize = 17

-- Velocidade e turbo
local dash = scaled(panel(gui, "Painel", UDim2.fromOffset(250, 62), UDim2.new(0.5, 0, 1, -12), Vector2.new(0.5, 1), INK))
local speedText = label(dash, "Velocidade", "0 km/h", UDim2.new(1, -24, 0, 26), UDim2.fromOffset(12, 6))
local bar = panel(dash, "Barra", UDim2.new(1, -24, 0, 16), UDim2.fromOffset(12, 37), Vector2.zero, Color3.fromRGB(98, 92, 108))
local fill = panel(bar, "Turbo", UDim2.fromScale(1, 1), UDim2.new(), Vector2.zero, RED)
label(bar, "Nome", "TURBO", UDim2.fromScale(1, 0.9), UDim2.fromScale(0, 0.05), { ZIndex = 2 })

-- Mensagens
local big = scaled(label(gui, "Contagem", "", UDim2.fromOffset(500, 130), UDim2.fromScale(0.5, 0.36), { AnchorPoint = Vector2.new(0.5, 0.5), TextColor3 = YELLOW }))
make("UIStroke", big, { Color = INK, Thickness = 6 })
local trick = scaled(label(gui, "Manobra", "", UDim2.fromOffset(460, 52), UDim2.fromScale(0.5, 0.27), { AnchorPoint = Vector2.new(0.5, 0.5) }))
make("UIStroke", trick, { Color = PURPLE, Thickness = 4 })
local toast = scaled(panel(gui, "Aviso", UDim2.fromOffset(520, 44), UDim2.new(0.5, 0, 1, -88), Vector2.new(0.5, 1), CREAM))
local toastText = label(toast, "Texto", "", UDim2.new(1, -28, 1, -18), UDim2.fromOffset(14, 9), { TextColor3 = INK })
toast.Visible = false
local tokens: { [any]: number } = {}
local function flash(item: any, seconds: number, hide: () -> ())
	local token = (tokens[item] or 0) + 1
	tokens[item] = token
	task.delay(seconds, function()
		if tokens[item] == token then
			hide()
		end
	end)
end
local function showToast(text: string)
	toastText.Text = text
	toast.Visible = true
	flash(toast, 4.5, function()
		toast.Visible = false
	end)
end
local function pop(item: any, text: string, seconds: number)
	item.Text = text
	if not GuiService.ReducedMotionEnabled then
		item.Rotation = -7
		TweenService:Create(item, TweenInfo.new(0.3, Enum.EasingStyle.Back), { Rotation = 0 }):Play()
	end
	flash(item, seconds, function()
		item.Text = ""
	end)
end

-- Resultado
local result = scaled(panel(gui, "Resultado", UDim2.fromOffset(430, 250), UDim2.fromScale(0.5, 0.48), Vector2.new(0.5, 0.5), CREAM))
result.Visible = false
local ribbon = panel(result, "Faixa", UDim2.new(1, 0, 0, 66), UDim2.new(), Vector2.zero, INK)
local resultTitle = label(ribbon, "Titulo", "", UDim2.new(1, -30, 0, 40), UDim2.fromOffset(15, 13))
local resultDetail = label(result, "Detalhe", "", UDim2.new(1, -40, 0, 28), UDim2.fromOffset(20, 82), { TextColor3 = INK })
local resultCoins = label(result, "Moedas", "", UDim2.new(1, -40, 0, 34), UDim2.fromOffset(20, 122), { TextColor3 = GREEN })
local again: string? = nil
local againButton = button(result, "DeNovo", "De novo!", UDim2.fromOffset(185, 52), RED, function()
	result.Visible = false
	if again then
		Action:FireServer("play", again)
	end
end)
againButton.Position = UDim2.fromOffset(20, 180)
button(result, "Fechar", "Fechar", UDim2.fromOffset(185, 52), BLUE, function()
	result.Visible = false
end).Position = UDim2.fromOffset(225, 180)

-- Garagem
garage = scaled(panel(gui, "Garagem", UDim2.fromOffset(820, 400), UDim2.fromScale(0.5, 0.5), Vector2.new(0.5, 0.5), CREAM))
garage.Visible = false
label(garage, "Titulo", "Garagem", UDim2.fromOffset(300, 40), UDim2.fromOffset(24, 14), { TextColor3 = INK, TextXAlignment = Enum.TextXAlignment.Left })
button(garage, "Fechar", "X", UDim2.fromOffset(44, 44), RED, function()
	garage.Visible = false
end).Position = UDim2.new(1, -58, 0, 12)
local cards = {}
for i, id in Config.TruckOrder do
	local info = Config.Trucks[id]
	local card = panel(garage, id, UDim2.fromOffset(185, 316), UDim2.fromOffset(20 + (i - 1) * 198, 68), Vector2.zero, info.color:Lerp(CREAM, 0.6))
	local view = make("ViewportFrame", card, { Name = "Foto", Size = UDim2.new(1, -12, 0, 132), Position = UDim2.fromOffset(6, 6), BackgroundTransparency = 1, Ambient = Color3.fromRGB(190, 185, 195), LightColor = Color3.fromRGB(255, 246, 228), LightDirection = Vector3.new(-1, -1, 0.6) })
	local model = ReplicatedStorage:WaitForChild("Trucks"):WaitForChild(id):Clone()
	model:PivotTo(CFrame.new())
	model.Parent = view
	local lens = make("Camera", view, { CFrame = CFrame.lookAt(Vector3.new(16, 8, -24), Vector3.new(0, 0.6, 0)), FieldOfView = 46 })
	view.CurrentCamera = lens
	label(card, "Nome", info.label, UDim2.new(1, -20, 0, 28), UDim2.fromOffset(10, 140), { TextColor3 = INK })
	for row, stat in { { "Velocidade", info.speed, 90, 130 }, { "Arrancada", info.accel, 45, 85 }, { "Aderência", info.grip, 1.1, 1.8 } } do
		local y = 176 + (row - 1) * 27
		label(card, stat[1], stat[1], UDim2.fromOffset(82, 15), UDim2.fromOffset(10, y), { TextColor3 = INK, TextXAlignment = Enum.TextXAlignment.Left })
		local track = panel(card, "Barra", UDim2.fromOffset(76, 11), UDim2.fromOffset(98, y + 2), Vector2.zero, INK)
		panel(track, "Valor", UDim2.fromScale((stat[2] - stat[3]) / (stat[4] - stat[3]), 1), UDim2.new(), Vector2.zero, info.color)
	end
	local buy = button(card, "Escolher", "", UDim2.new(1, -20, 0, 44), GREEN, function()
		Action:FireServer("truck", id)
	end)
	buy.Position = UDim2.fromOffset(10, 262)
	cards[id] = buy
end
local function refreshGarage()
	local money = player:GetAttribute("Coins") or 0
	coinText.Text = tostring(money)
	unsaved.Visible = player:GetAttribute("SaveOff") == true
	for id, buy in cards do
		local price = Config.Trucks[id].price
		if player:GetAttribute("Truck") == id then
			buy.Text, buy.BackgroundColor3 = "Em uso", INK
		elseif player:GetAttribute("Owns_" .. id) then
			buy.Text, buy.BackgroundColor3 = "Usar", BLUE
		else
			buy.Text = `{price} moedas`
			buy.BackgroundColor3 = if money >= price then GREEN else Color3.fromRGB(150, 146, 156)
		end
	end
end

-- Seta do próximo checkpoint
local marker = make("Part", Workspace, { Name = "MarcaCheckpoint", Anchored = true, CanCollide = false, CanQuery = false, Transparency = 1, Size = Vector3.one })
local arrow = make("BillboardGui", marker, { Size = UDim2.fromOffset(110, 78), AlwaysOnTop = true, Enabled = false, LightInfluence = 0 })
local arrowText = label(arrow, "Seta", "", UDim2.fromScale(1, 1), UDim2.new(), { TextColor3 = YELLOW })
make("UIStroke", arrowText, { Color = INK, Thickness = 3 })

local beep = make("Sound", SoundService, { Name = "Beep", SoundId = Config.Sounds.Beep, Volume = 0.5 })
Notify.OnClientEvent:Connect(function(kind: string, value: any)
	if kind == "toast" then
		showToast(value)
	elseif kind == "count" then
		result.Visible = false
		pop(big, value, 0.9)
		beep.PlaybackSpeed = if value == "VAI!" then 1.6 else 1
		beep:Play()
	elseif kind == "trick" then
		pop(trick, value, 1.6)
	elseif kind == "result" then
		resultTitle.Text = value.title
		ribbon.BackgroundColor3 = MEDALS[value.medal] or INK
		resultTitle.TextColor3 = if value.medal > 0 then INK else CREAM
		resultDetail.Text = value.detail .. (if value.best then "  •  Recorde!" else "")
		resultCoins.Text = `+{value.coins} moedas`
		again = value.again
		result.Visible = true
	end
end)

local NAMES = { lobby = "A corrida vai começar!", race = "Corrida", crush = "Esmaga-Carros", jump = "Salto Longo", stunt = "Manobras" }
RunService.RenderStepped:Connect(function()
	local activity = player:GetAttribute("Activity")
	menu.Visible = activity == nil and not garage.Visible and not result.Visible
	board.Visible = activity ~= nil
	-- Aviso fica no topo quando o placar não está lá, longe dos botões da garagem.
	toast.AnchorPoint = if activity then Vector2.new(0.5, 1) else Vector2.new(0.5, 0)
	toast.Position = if activity then UDim2.new(0.5, 0, 1, -88) else UDim2.new(0.5, 0, 0, 10)
	if activity then
		garage.Visible = false
		boardTitle.Text = NAMES[activity] or ""
		local left = math.max((player:GetAttribute("EndsAt") or 0) - Workspace:GetServerTimeNow(), 0)
		boardTime.Text = if player:GetAttribute("EndsAt") then string.format("%d:%02d", left // 60, left % 60) else ""
		if activity == "race" then
			boardLeft.Text = if player:GetAttribute("Lap")
				then `{player:GetAttribute("Position")}º de {player:GetAttribute("Racers")}  •  Volta {player:GetAttribute("Lap")}/{Config.Race.laps}`
				else "Prepare-se!"
		elseif activity == "lobby" then
			boardLeft.Text = "Aguardando pilotos"
		else
			boardLeft.Text = `{player:GetAttribute("Score") or 0} {Config.Challenges[activity].unit}`
		end
	end
	local target = player:GetAttribute("Target")
	arrow.Enabled = target ~= nil
	if target then
		marker.Position = target + Vector3.new(0, 20, 0)
		local distance = (Workspace.CurrentCamera.CFrame.Position - marker.Position).Magnitude
		arrowText.Text = `{math.floor(distance / 3)} m\n▼`
	end
	local fuel = player:GetAttribute("Fuel") or 100
	fill.Size = UDim2.fromScale(math.clamp(fuel / 100, 0, 1), 1)
	speedText.Text = `{math.floor((player:GetAttribute("Speed") or 0) * 1.1)} km/h`
end)

player.AttributeChanged:Connect(function(name)
	if name == "Coins" or name == "Truck" or name == "SaveOff" or string.sub(name, 1, 5) == "Owns_" then
		refreshGarage()
	end
end)
refreshGarage()
fit()
Workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
showToast(if game:GetService("UserInputService").TouchEnabled
	then "Use o direcional para dirigir e segure TURBO nas rampas"
	else "WASD dirige  •  Espaço = turbo  •  R = desvirar")
for _, kind in { Enum.CoreGuiType.Backpack, Enum.CoreGuiType.Health } do
	pcall(StarterGui.SetCoreGuiEnabled, StarterGui, kind, false)
end
