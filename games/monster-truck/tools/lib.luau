-- Carrega os módulos do jogo fora do Roblox (Lune), com os tipos do Roblox como globais.
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")

local lib = {}
local cache = {}
local env = {
	Vector3 = roblox.Vector3, CFrame = roblox.CFrame, Color3 = roblox.Color3, Enum = roblox.Enum,
	script = { Parent = setmetatable({}, { __index = function(_, k) return k end }) },
}
function env.require(name)
	return lib.shared(name)
end
function lib.shared(name: string): any
	if not cache[name] then
		cache[name] = luau.load(fs.readFile(`src/shared/{name}.luau`), { debugName = name, environment = env })()
	end
	return cache[name]
end
return lib
