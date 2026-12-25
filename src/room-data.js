function isRoomObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeRoomData(input, defaults = {}) {
    if (!isRoomObject(input) || (!Array.isArray(input.floorFurni) && !Array.isArray(input.wallFurni) && !input.floorplan)) {
        throw new TypeError('Arquivo JSON invalido de quarto');
    }
    for (const key of ['floorFurni', 'wallFurni', 'captureErrors', 'wiredConfigs']) {
        if (input[key] !== undefined && !Array.isArray(input[key])) throw new TypeError(`${key} deve ser uma lista`);
    }
    if (input.floorplan !== undefined && typeof input.floorplan !== 'string') {
        throw new TypeError('floorplan deve ser texto');
    }
    for (const key of ['roomId', 'wallHeight', 'doorX', 'doorY', 'doorDir', 'wallThickness', 'floorThickness']) {
        if (input[key] !== undefined && (typeof input[key] !== 'number' || !Number.isFinite(input[key]))) {
            throw new TypeError(`${key} deve ser um numero finito`);
        }
    }
    if (input.hideWalls !== undefined && typeof input.hideWalls !== 'boolean') throw new TypeError('hideWalls deve ser booleano');
    if (input.paint !== undefined && !isRoomObject(input.paint)) throw new TypeError('paint deve ser um objeto');

    const floorFurni = (input.floorFurni || []).map((mobi, index) => {
        if (!isRoomObject(mobi) || typeof mobi.key !== 'string' || !mobi.key ||
            !Number.isSafeInteger(mobi.x) || mobi.x < 0 || !Number.isSafeInteger(mobi.y) || mobi.y < 0 ||
            (mobi.z !== undefined && (typeof mobi.z !== 'number' || !Number.isFinite(mobi.z))) ||
            (mobi.dir !== undefined && !Number.isSafeInteger(mobi.dir))) {
            throw new TypeError(`Mobi de chao invalido na posicao ${index + 1}`);
        }
        return { ...mobi, z: mobi.z ?? 0, dir: mobi.dir ?? 0 };
    });
    const wallFurni = (input.wallFurni || []).map((mobi, index) => {
        if (!isRoomObject(mobi) || typeof mobi.key !== 'string' || !mobi.key || typeof mobi.location !== 'string') {
            throw new TypeError(`Mobi de parede invalido na posicao ${index + 1}`);
        }
        return { ...mobi };
    });
    return { ...defaults, ...input, floorFurni, wallFurni, paint: { ...(input.paint || {}) } };
}
