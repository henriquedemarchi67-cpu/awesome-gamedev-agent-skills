-- Ajustes do jogo. Mexa aqui para mudar velocidade, prêmios, metas e pista.
local Config = {}

Config.Gravity = 90
Config.LaneZ = -390 -- pista do salto longo
Config.JumpStartX = -430
Config.JumpLipX = -90
Config.JumpHeight = 24
Config.SpawnPosition = Vector3.new(0, 7, 95)
Config.StuntCenter = Vector3.new(0, 0, 405)

Config.TruckOrder = { "Trovao", "Tubarao", "Touro", "Dino" }
-- speed: studs/s; accel: studs/s²; grip: aderência lateral
Config.Trucks = {
	Trovao = { label = "Trovão", price = 0, speed = 105, accel = 62, grip = 1.5, color = Color3.fromRGB(235, 94, 72) },
	Tubarao = { label = "Tubarão", price = 500, speed = 113, accel = 64, grip = 1.6, color = Color3.fromRGB(84, 158, 205) },
	Touro = { label = "Touro", price = 1500, speed = 116, accel = 78, grip = 1.6, color = Color3.fromRGB(140, 96, 178) },
	Dino = { label = "Dino", price = 3500, speed = 124, accel = 80, grip = 1.75, color = Color3.fromRGB(112, 178, 92) },
}

Config.Race = {
	laps = 2,
	grid = 4,
	lobbySeconds = 8,
	timeout = 200,
	afterFirst = 35,
	rewards = { 200, 130, 80, 50 },
	botNames = { "Bigorna", "Pé de Chumbo", "Dona Marreta", "Zé Lama" },
}

-- metas: bronze, prata, ouro
Config.Challenges = {
	crush = { label = "Esmaga-Carros", seconds = 60, unit = "carros", goals = { 8, 15, 24 }, hint = "Passe por cima dos carros da arena!" },
	jump = { label = "Salto Longo", seconds = 35, unit = "m", goals = { 30, 42, 55 }, hint = "Acelere e guarde o turbo para a rampa!" },
	stunt = { label = "Manobras", seconds = 60, unit = "pts", goals = { 1000, 2500, 5000 }, hint = "No ar: S/ré = mortal para trás, A/D = giro." },
}
Config.MedalNames = { "Bronze", "Prata", "Ouro" }
Config.MedalRewards = { 50, 110, 200 }
Config.CrushCoins = 3

-- Traçado da corrida (X, Z), em circuito fechado. O primeiro ponto é a largada.
Config.TrackWidth = 46
Config.TrackPoints = {
	{ -40, 260 }, { 80, 260 }, { 220, 255 }, { 325, 200 }, { 345, 90 }, { 275, 10 }, { 290, -90 },
	{ 350, -175 }, { 290, -255 }, { 160, -265 }, { 60, -215 }, { -50, -215 }, { -150, -265 },
	{ -285, -255 }, { -345, -160 }, { -350, -50 }, { -350, 60 }, { -335, 175 }, { -220, 255 },
}

-- Lombadas grandes: distância a partir da largada, em studs
Config.TrackJumps = {
	{ at = 120, slope = 34, flat = 24, height = 9 },
	{ at = 1705, slope = 20, flat = 0, height = 4.5 },
	{ at = 1770, slope = 20, flat = 0, height = 4.5 },
	{ at = 1835, slope = 20, flat = 0, height = 4.5 },
}

-- Sons embutidos no Roblox. Troque por "rbxassetid://NUMERO" quando escolher os seus.
Config.Sounds = {
	Crush = "rbxasset://sounds/collide.wav",
	Beep = "rbxasset://sounds/electronicpingshort.wav",
	Engine = "", -- loop de motor: cole aqui um áudio da Creator Store
}

return Config
