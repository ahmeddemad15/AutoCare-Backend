import mongoose from "mongoose";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { Vehicle } from "../../models/vehicle/vehicle.model.js";
import {
  VEHICLE_IMAGES_DIR,
  VEHICLE_IMAGES_URL,
} from "../../middlewares/vehicleUpload.middleware.js";

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function getOwnerId(req) {
  return req.user?._id || req.user?.id;
}

function handleError(res, error, fallbackMessage) {
  if (error?.name === "ValidationError") {
    return res
      .status(400)
      .json({ message: Object.values(error.errors)[0].message });
  }
  if (error?.name === "CastError") {
    return res.status(400).json({ message: "Invalid data sent." });
  }
  if (error?.code === 11000) {
    return res
      .status(409)
      .json({ message: "You already have an active vehicle with this plate." });
  }
  return res.status(500).json({ message: fallbackMessage });
}

// Finds an active vehicle that belongs to the logged-in owner.
// If something is wrong it sends the response itself and returns null.
async function loadOwnedVehicle(req, res) {
  const { vehicleId } = req.params;
  if (!isValidObjectId(vehicleId)) {
    res.status(400).json({ message: "Invalid vehicle id." });
    return null;
  }

  const vehicle = await Vehicle.findOne({
    _id: vehicleId,
    owner: getOwnerId(req),
    isActive: true,
  });
  if (!vehicle) {
    res.status(404).json({ message: "Vehicle not found." });
    return null;
  }
  return vehicle;
}

async function removeImageFile(imageName) {
  if (!imageName) return;
  try {
    // basename() keeps us inside the uploads folder, whatever the stored value is
    await unlink(path.join(VEHICLE_IMAGES_DIR, path.basename(imageName)));
  } catch {
    // file is already gone, nothing to do
  }
}

export async function createVehicle(req, res) {
  try {
    const { name, year, plate, odometerKm } = req.body;
    const vehicle = await Vehicle.create({
      owner: getOwnerId(req),
      name,
      year,
      plate,
      odometerKm,
    });
    return res.status(201).json({ vehicle });
  } catch (error) {
    return handleError(res, error, "Could not create the vehicle.");
  }
}

export async function getMyVehicles(req, res) {
  try {
    const vehicles = await Vehicle.find({
      owner: getOwnerId(req),
      isActive: true,
    }).sort({ createdAt: -1 });
    return res.json({ vehicles });
  } catch (error) {
    return handleError(res, error, "Could not load vehicles.");
  }
}

export async function getVehicleById(req, res) {
  try {
    const vehicle = await loadOwnedVehicle(req, res);
    if (!vehicle) return;
    return res.json({ vehicle });
  } catch (error) {
    return handleError(res, error, "Could not load the vehicle.");
  }
}

// Body can contain: name, year, plate, odometerKm, oilChanged (true)
export async function updateVehicle(req, res) {
  try {
    const vehicle = await loadOwnedVehicle(req, res);
    if (!vehicle) return;

    const { odometerKm, oilChanged } = req.body;

    // The odometer can only go up
    if (odometerKm !== undefined) {
      const newKm = Number(odometerKm);
      if (!Number.isFinite(newKm) || newKm < vehicle.odometerKm) {
        return res.status(400).json({
          message: `Odometer must be at least ${vehicle.odometerKm} km.`,
        });
      }
      vehicle.odometerKm = newKm;
    }

    for (const key of ["name", "year", "plate"]) {
      if (req.body[key] !== undefined) vehicle[key] = req.body[key];
    }

    // "Oil changed" resets the oil counter to the current odometer
    if (oilChanged === true) {
      vehicle.lastOilChangeKm = vehicle.odometerKm;
    }

    await vehicle.save();
    return res.json({ vehicle });
  } catch (error) {
    return handleError(res, error, "Could not update the vehicle.");
  }
}

// Soft delete: the car disappears from the garage, but its expenses stay valid
export async function deleteVehicle(req, res) {
  try {
    const vehicle = await loadOwnedVehicle(req, res);
    if (!vehicle) return;

    const oldImage = vehicle.image;
    vehicle.isActive = false;
    vehicle.image = undefined;
    await vehicle.save();
    await removeImageFile(oldImage);

    return res.json({ message: "Vehicle removed.", vehicleId: vehicle._id });
  } catch (error) {
    return handleError(res, error, "Could not delete the vehicle.");
  }
}

export async function uploadVehicleImage(req, res) {
  const file = req.file;
  if (!file) {
    return res
      .status(400)
      .json({ message: "Send an image in the 'image' field." });
  }

  try {
    const vehicle = await loadOwnedVehicle(req, res);
    if (!vehicle) {
      // The upload is already on disk, so remove it
      await removeImageFile(file.filename);
      return;
    }

    const oldImage = vehicle.image;
    vehicle.image = `${VEHICLE_IMAGES_URL}/${file.filename}`;
    await vehicle.save();
    await removeImageFile(oldImage);

    return res.json({ vehicle });
  } catch (error) {
    await removeImageFile(file.filename);
    return handleError(res, error, "Could not upload the vehicle image.");
  }
}
