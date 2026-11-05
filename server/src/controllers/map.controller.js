/**
 * server/src/controllers/map.controller.js
 * Map configuration, Place CRUD, Walkway Graph, Overlays, GeoJSON, OSM import, and Validation.
 */

import fs from 'fs';
import path from 'path';
import Event from '../models/Event.model.js';
import Place from '../models/Place.model.js';
import MapNode from '../models/MapNode.model.js';
import MapEdge from '../models/MapEdge.model.js';
import MapOverlay from '../models/MapOverlay.model.js';
import EventUpdate from '../models/EventUpdate.model.js';
import Registration from '../models/Registration.model.js';
import { canViewEvent, canManageEvent } from '../services/eventAccess.service.js';
import { recordAudit } from '../services/auditLog.service.js';
import { io } from '../socket/io.js';
import {
  haversineDistance,
  validateWalkwayGraph,
  buildGeoJSON,
  parseGeoJSON,
} from '../services/mapGraph.service.js';
import { STORAGE_DIR, deleteStoredFile } from '../services/storage.service.js';

/**
 * GET /api/organizer/events/:id/map/config
 */
export const getOrganizerMapConfig = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const [placesCount, nodesCount, edgesCount, overlaysCount] = await Promise.all([
      Place.countDocuments({ event: event._id }),
      MapNode.countDocuments({ event: event._id }),
      MapEdge.countDocuments({ event: event._id }),
      MapOverlay.countDocuments({ event: event._id }),
    ]);

    const baseMap = event.map ? (event.map.toObject ? event.map.toObject() : event.map) : {};
    const hasVenueCoords = event.venue && typeof event.venue === 'object' && event.venue.lat != null && event.venue.lng != null;
    const isDefaultCenter = !baseMap.center || (baseMap.center.lat === 28.545 && baseMap.center.lng === 77.192);
    const effectiveCenter = (hasVenueCoords && isDefaultCenter)
      ? { lat: Number(event.venue.lat), lng: Number(event.venue.lng) }
      : (baseMap.center || (hasVenueCoords ? { lat: Number(event.venue.lat), lng: Number(event.venue.lng) } : { lat: 28.545, lng: 77.192 }));
    const resolvedMap = {
      ...baseMap,
      center: effectiveCenter,
      zoom: baseMap.zoom || 17,
      levels: baseMap.levels?.length ? baseMap.levels : [{ key: '0', label: 'Ground Floor', order: 0 }],
      defaultLevel: baseMap.defaultLevel || '0',
    };

    res.json({
      success: true,
      data: {
        map: resolvedMap,
        counts: {
          places: placesCount,
          nodes: nodesCount,
          edges: edgesCount,
          overlays: overlaysCount,
        },
        packVersion: event.packVersion || 1,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/map/config
 */
export const updateMapConfig = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const { center, zoom, bounds, levels, defaultLevel } = req.body;

    if (center && (center.lat < -90 || center.lat > 90 || center.lng < -180 || center.lng > 180)) {
      return res.status(400).json({ success: false, message: 'Invalid center coordinates' });
    }

    event.map = {
      center: center || event.map?.center || { lat: 28.545, lng: 77.192 },
      zoom: zoom !== undefined ? Number(zoom) : event.map?.zoom || 17,
      bounds: bounds || event.map?.bounds || null,
      levels: Array.isArray(levels) && levels.length > 0 ? levels : event.map?.levels || [{ key: '0', label: 'Ground Floor', order: 0 }],
      defaultLevel: defaultLevel || event.map?.defaultLevel || '0',
    };

    await event.save();

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:map_config_update',
      targetType: 'Event',
      targetId: event._id,
      details: { map: event.map },
      req,
    });

    res.json({ success: true, data: event.map });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/map/places
 */
export const getPlaces = async (req, res) => {
  try {
    const { level, category, status, search } = req.query;
    const query = { event: req.params.id };

    if (level) query.level = String(level);
    if (category) query.category = category;
    if (status) query.status = status;
    if (search) {
      query.$text = { $search: search };
    }

    const places = await Place.find(query).sort({ level: 1, order: 1, name: 1 });
    res.json({ success: true, data: places });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/places
 */
export const createPlace = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const {
      name,
      aliases,
      category,
      description,
      location,
      level,
      parentPlace,
      nodeId,
      openingHours,
      accessibility,
      status,
      statusReason,
      visibility,
      linkedZone,
      order,
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Place name is required' });
    }

    if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
      return res.status(400).json({ success: false, message: 'Valid location {lat, lng} is required' });
    }

    if (location.lat < -90 || location.lat > 90 || location.lng < -180 || location.lng > 180) {
      return res.status(400).json({ success: false, message: 'Coordinates out of valid range (-90..90, -180..180)' });
    }

    const place = await Place.create({
      event: event._id,
      name: name.trim(),
      aliases: Array.isArray(aliases) ? aliases.map((a) => a.trim()).filter(Boolean) : [],
      category: category || 'other',
      description: description || '',
      location: { lat: location.lat, lng: location.lng },
      level: level || '0',
      parentPlace: parentPlace || null,
      nodeId: nodeId || null,
      openingHours: openingHours || {},
      accessibility: accessibility || {},
      status: status || 'open',
      statusReason: statusReason || '',
      visibility: visibility || 'public',
      linkedZone: linkedZone || null,
      order: Number(order) || 0,
    });

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:place_create',
      targetType: 'Place',
      targetId: place._id,
      details: { name: place.name, category: place.category },
      req,
    });

    res.status(201).json({ success: true, data: place });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/map/places/:placeId
 */
export const updatePlace = async (req, res) => {
  try {
    const place = await Place.findOne({ _id: req.params.placeId, event: req.params.id });
    if (!place) return res.status(404).json({ success: false, message: 'Place not found' });

    const updates = req.body;
    if (updates.name !== undefined) place.name = updates.name.trim();
    if (updates.aliases !== undefined) place.aliases = Array.isArray(updates.aliases) ? updates.aliases : [];
    if (updates.category !== undefined) place.category = updates.category;
    if (updates.description !== undefined) place.description = updates.description;
    if (updates.level !== undefined) place.level = String(updates.level);
    if (updates.parentPlace !== undefined) place.parentPlace = updates.parentPlace || null;
    if (updates.nodeId !== undefined) place.nodeId = updates.nodeId || null;
    if (updates.openingHours !== undefined) place.openingHours = updates.openingHours;
    if (updates.accessibility !== undefined) place.accessibility = updates.accessibility;
    if (updates.status !== undefined) place.status = updates.status;
    if (updates.statusReason !== undefined) place.statusReason = updates.statusReason;
    if (updates.visibility !== undefined) place.visibility = updates.visibility;
    if (updates.linkedZone !== undefined) place.linkedZone = updates.linkedZone || null;
    if (updates.order !== undefined) place.order = Number(updates.order);

    if (updates.location) {
      if (
        typeof updates.location.lat !== 'number' ||
        typeof updates.location.lng !== 'number' ||
        updates.location.lat < -90 ||
        updates.location.lat > 90 ||
        updates.location.lng < -180 ||
        updates.location.lng > 180
      ) {
        return res.status(400).json({ success: false, message: 'Coordinates out of valid range' });
      }
      place.location = { lat: updates.location.lat, lng: updates.location.lng };
    }

    await place.save();

    await recordAudit({
      event: req.params.id,
      user: req.user,
      action: 'event:place_update',
      targetType: 'Place',
      targetId: place._id,
      details: { name: place.name },
      req,
    });

    res.json({ success: true, data: place });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/map/places/:placeId
 */
export const deletePlace = async (req, res) => {
  try {
    const place = await Place.findOneAndDelete({ _id: req.params.placeId, event: req.params.id });
    if (!place) return res.status(404).json({ success: false, message: 'Place not found' });

    await recordAudit({
      event: req.params.id,
      user: req.user,
      action: 'event:place_delete',
      targetType: 'Place',
      targetId: req.params.placeId,
      details: { name: place.name },
      req,
    });

    res.json({ success: true, message: 'Place deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/places/bulk
 */
export const bulkImportPlaces = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const { places } = req.body;
    if (!Array.isArray(places) || places.length === 0) {
      return res.status(400).json({ success: false, message: 'places array is required' });
    }

    if (places.length > 500) {
      return res.status(400).json({ success: false, message: 'Maximum 500 places per bulk import' });
    }

    const docs = places.map((p, idx) => {
      if (!p.name || !p.location || typeof p.location.lat !== 'number' || typeof p.location.lng !== 'number') {
        throw new Error(`Invalid place at index ${idx}: name and coordinates required`);
      }
      return {
        ...p,
        event: event._id,
        level: p.level || '0',
        order: Number(p.order) || idx,
      };
    });

    const inserted = await Place.insertMany(docs);

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:places_bulk_import',
      targetType: 'Place',
      details: { count: inserted.length },
      req,
    });

    res.status(201).json({ success: true, count: inserted.length, data: inserted });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/map/graph
 */
export const getGraph = async (req, res) => {
  try {
    const [nodes, edges] = await Promise.all([
      MapNode.find({ event: req.params.id }).sort({ level: 1, nodeId: 1 }),
      MapEdge.find({ event: req.params.id }),
    ]);

    res.json({
      success: true,
      data: {
        nodes,
        edges,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/organizer/events/:id/map/graph
 * Validated bulk PUT (all-or-nothing wipe and replace).
 */
export const saveGraph = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const { nodes = [], edges = [] } = req.body;

    if (!Array.isArray(nodes) || !Array.isArray(edges)) {
      return res.status(400).json({ success: false, message: 'nodes and edges arrays are required' });
    }

    if (nodes.length > 3000 || edges.length > 5000) {
      return res.status(400).json({ success: false, message: 'Graph exceeds maximum node/edge limits (3000 nodes, 5000 edges)' });
    }

    // 1. Validate Nodes
    const nodeSet = new Set();
    const nodeCoords = new Map();

    const preparedNodes = nodes.map((n, idx) => {
      const id = String(n.nodeId || `node-${idx + 1}`).trim();
      if (!id) throw new Error(`Node at index ${idx} missing nodeId`);
      if (nodeSet.has(id)) throw new Error(`Duplicate nodeId '${id}' in graph`);
      nodeSet.add(id);

      const lat = n.location?.lat;
      const lng = n.location?.lng;
      if (typeof lat !== 'number' || typeof lng !== 'number' || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error(`Node '${id}' coordinates out of valid range (-90..90, -180..180)`);
      }

      nodeCoords.set(id, { lat, lng, level: String(n.level || '0') });

      return {
        event: event._id,
        nodeId: id,
        location: { lat, lng },
        level: String(n.level || '0'),
        kind: n.kind || 'junction',
        name: n.name || '',
        connectorGroup: n.connectorGroup || null,
      };
    });

    // 2. Validate Edges & Calculate Lengths
    const edgePairSet = new Set();
    const preparedEdges = edges.map((e, idx) => {
      const from = String(e.from).trim();
      const to = String(e.to).trim();
      const edgeId = String(e.edgeId || `edge-${from}-${to}-${idx + 1}`).trim();

      if (!from || !to) throw new Error(`Edge at index ${idx} missing from/to node`);
      if (from === to) throw new Error(`Self-loop detected on edge '${edgeId}' (from equals to)`);
      if (!nodeSet.has(from)) throw new Error(`Dangling edge '${edgeId}': from node '${from}' does not exist`);
      if (!nodeSet.has(to)) throw new Error(`Dangling edge '${edgeId}': to node '${to}' does not exist`);

      const pairKey = [from, to].sort().join('<->');
      if (edgePairSet.has(pairKey)) {
        throw new Error(`Duplicate edge detected between '${from}' and '${to}'`);
      }
      edgePairSet.add(pairKey);

      const fromCoord = nodeCoords.get(from);
      const toCoord = nodeCoords.get(to);

      let computedLength = 0;
      if (fromCoord.level !== toCoord.level) {
        // Connector across levels: use configured length or default 5m
        computedLength = Number(e.lengthMeters) || 5.0;
      } else {
        computedLength = haversineDistance(fromCoord.lat, fromCoord.lng, toCoord.lat, toCoord.lng);
      }

      return {
        event: event._id,
        edgeId,
        from,
        to,
        lengthMeters: computedLength,
        bidirectional: e.bidirectional !== false,
        accessible: e.accessible !== false,
        kind: e.kind || (fromCoord.level !== toCoord.level ? 'stairs' : 'path'),
        indoor: Boolean(e.indoor),
        closed: {
          isClosed: Boolean(e.closed?.isClosed),
          reason: e.closed?.reason || '',
          until: e.closed?.until ? new Date(e.closed.until) : null,
        },
      };
    });

    // 3. Atomic Wipe & Replace
    await Promise.all([
      MapNode.deleteMany({ event: event._id }),
      MapEdge.deleteMany({ event: event._id }),
    ]);

    if (preparedNodes.length > 0) {
      await MapNode.insertMany(preparedNodes);
    }
    if (preparedEdges.length > 0) {
      await MapEdge.insertMany(preparedEdges);
    }

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:graph_bulk_update',
      targetType: 'MapGraph',
      details: { nodesCount: preparedNodes.length, edgesCount: preparedEdges.length },
      req,
    });

    res.json({
      success: true,
      data: {
        nodes: preparedNodes,
        edges: preparedEdges,
        stats: {
          nodes: preparedNodes.length,
          edges: preparedEdges.length,
        },
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/validate-graph
 */
export const validateGraphEndpoint = async (req, res) => {
  try {
    const [nodes, edges, places] = await Promise.all([
      MapNode.find({ event: req.params.id }).lean(),
      MapEdge.find({ event: req.params.id }).lean(),
      Place.find({ event: req.params.id }).lean(),
    ]);

    const report = validateWalkwayGraph(nodes, edges, places);
    res.json({ success: true, data: report });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/map/geojson
 */
export const exportGeoJSON = async (req, res) => {
  try {
    const [places, nodes, edges] = await Promise.all([
      Place.find({ event: req.params.id }).lean(),
      MapNode.find({ event: req.params.id }).lean(),
      MapEdge.find({ event: req.params.id }).lean(),
    ]);

    const geojson = buildGeoJSON(places, nodes, edges);
    res.json(geojson);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/geojson
 */
export const importGeoJSON = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const parsed = parseGeoJSON(req.body);

    res.json({
      success: true,
      message: 'GeoJSON parsed and validated successfully',
      data: {
        placesCount: parsed.places.length,
        nodesCount: parsed.nodes.length,
        edgesCount: parsed.edges.length,
        parsed,
      },
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/osm-import
 */
export const importOsmWalkways = async (req, res) => {
  try {
    const { south, west, north, east } = req.body;
    if (
      typeof south !== 'number' ||
      typeof west !== 'number' ||
      typeof north !== 'number' ||
      typeof east !== 'number'
    ) {
      return res.status(400).json({ success: false, message: 'Bounding box {south, west, north, east} is required' });
    }

    if (Math.abs(north - south) > 0.05 || Math.abs(east - west) > 0.05) {
      return res.status(400).json({
        success: false,
        message: 'Bounding box exceeds maximum size limit (0.05 x 0.05 degrees ~ 5km)',
      });
    }

    const query = `[out:json][timeout:10];(way["highway"~"footway|path|pedestrian|steps|corridor"](${south},${west},${north},${east}););out body;>;out skel qt;`;
    const overpassUrl = 'https://overpass-api.de/api/interpreter';

    let osmData = null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(`${overpassUrl}?data=${encodeURIComponent(query)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'EventOS-Map-Importer/1.0' },
      });
      clearTimeout(timeoutId);
      if (response.ok) {
        osmData = await response.json();
      }
    } catch {
      // Overpass network failure or offline simulation
    }

    const draftNodes = [];
    const draftEdges = [];

    if (osmData && Array.isArray(osmData.elements)) {
      const nodeMap = new Map();
      osmData.elements.forEach((el) => {
        if (el.type === 'node') {
          nodeMap.set(el.id, { lat: el.lat, lng: el.lon });
        }
      });

      let edgeIdx = 1;
      osmData.elements.forEach((el) => {
        if (el.type === 'way' && Array.isArray(el.nodes)) {
          for (let i = 0; i < el.nodes.length - 1; i++) {
            const u = el.nodes[i];
            const v = el.nodes[i + 1];
            const coordU = nodeMap.get(u);
            const coordV = nodeMap.get(v);
            if (coordU && coordV) {
              const uId = `osm-${u}`;
              const vId = `osm-${v}`;

              draftNodes.push({ nodeId: uId, location: coordU, level: '0', kind: 'junction' });
              draftNodes.push({ nodeId: vId, location: coordV, level: '0', kind: 'junction' });

              const lengthMeters = haversineDistance(coordU.lat, coordU.lng, coordV.lat, coordV.lng);
              draftEdges.push({
                edgeId: `osm-e-${edgeIdx++}`,
                from: uId,
                to: vId,
                lengthMeters,
                accessible: el.tags?.highway !== 'steps',
                kind: el.tags?.highway === 'steps' ? 'stairs' : 'path',
                indoor: false,
                bidirectional: true,
              });
            }
          }
        }
      });
    }

    res.json({
      success: true,
      disclaimer: 'OpenStreetMap walkways imported as draft. Note: OpenStreetMap data may be incomplete or outdated.',
      data: {
        nodesCount: draftNodes.length,
        edgesCount: draftEdges.length,
        nodes: draftNodes,
        edges: draftEdges,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/organizer/events/:id/map/overlays
 */
export const getOverlays = async (req, res) => {
  try {
    const overlays = await MapOverlay.find({ event: req.params.id }).sort({ level: 1, createdAt: 1 });
    res.json({
      success: true,
      data: overlays.map((o) => ({
        ...o.toObject(),
        imageUrl: `/api/events/${req.params.id}/map/overlays/${o._id}/image`,
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/overlays
 */
export const createOverlay = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Overlay image file is required' });
    }

    const { name, level = '0', north, south, east, west, opacity = 0.7 } = req.body;

    if (!name || !name.trim()) {
      deleteStoredFile(req.file.filename);
      return res.status(400).json({ success: false, message: 'Overlay name is required' });
    }

    const n = Number(north);
    const s = Number(south);
    const e = Number(east);
    const w = Number(west);

    if (isNaN(n) || isNaN(s) || isNaN(e) || isNaN(w)) {
      deleteStoredFile(req.file.filename);
      return res.status(400).json({ success: false, message: 'Valid bounding coordinates {north, south, east, west} are required' });
    }

    const overlay = await MapOverlay.create({
      event: event._id,
      name: name.trim(),
      level: String(level),
      storageKey: req.file.filename,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
      fileSize: req.file.size,
      bounds: { north: n, south: s, east: e, west: w },
      opacity: Math.max(0, Math.min(1, Number(opacity) || 0.7)),
    });

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:overlay_create',
      targetType: 'MapOverlay',
      targetId: overlay._id,
      details: { name: overlay.name, level: overlay.level },
      req,
    });

    res.status(201).json({
      success: true,
      data: {
        ...overlay.toObject(),
        imageUrl: `/api/events/${event._id}/map/overlays/${overlay._id}/image`,
      },
    });
  } catch (err) {
    if (req.file) deleteStoredFile(req.file.filename);
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * DELETE /api/organizer/events/:id/map/overlays/:overlayId
 */
export const deleteOverlay = async (req, res) => {
  try {
    const overlay = await MapOverlay.findOneAndDelete({ _id: req.params.overlayId, event: req.params.id });
    if (!overlay) return res.status(404).json({ success: false, message: 'Overlay not found' });

    deleteStoredFile(overlay.storageKey);

    await recordAudit({
      event: req.params.id,
      user: req.user,
      action: 'event:overlay_delete',
      targetType: 'MapOverlay',
      targetId: req.params.overlayId,
      details: { name: overlay.name },
      req,
    });

    res.json({ success: true, message: 'Overlay deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * POST /api/organizer/events/:id/map/publish
 * Bumps packVersion, creates EventUpdate (map-change), audits, and broadcasts.
 */
export const publishMapUpdate = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    event.packVersion = (event.packVersion || 1) + 1;
    await event.save();

    const [placesCount, nodesCount, edgesCount] = await Promise.all([
      Place.countDocuments({ event: event._id }),
      MapNode.countDocuments({ event: event._id }),
      MapEdge.countDocuments({ event: event._id }),
    ]);

    const update = await EventUpdate.create({
      event: event._id,
      version: event.packVersion,
      summary: `Campus map & walkway graph updated (v${event.packVersion}): ${placesCount} places, ${nodesCount} walkway nodes.`,
      changes: {
        type: 'map-change',
        placesCount,
        nodesCount,
        edgesCount,
      },
      createdBy: req.user._id,
      createdAt: new Date(),
    });

    await recordAudit({
      event: event._id,
      user: req.user,
      action: 'event:map_publish',
      targetType: 'EventUpdate',
      targetId: update._id,
      details: { packVersion: event.packVersion, summary: update.summary },
      req,
    });

    io.to(`event:${event._id}`).emit('event:map_update', {
      eventId: event._id,
      packVersion: event.packVersion,
      summary: update.summary,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: 'Map updates published to attendees successfully',
      data: {
        packVersion: event.packVersion,
        update,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id/map (Public, visibility-filtered)
 */
export const getPublicMap = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const isStaff = await canManageEvent(req.user, event, 'map:manage');
    let isRegistered = false;
    if (req.user) {
      isRegistered = Boolean(
        await Registration.exists({ event: event._id, user: req.user._id, status: 'registered' })
      );
    }

    const placeFilter = { event: event._id };
    if (!isStaff) {
      if (isRegistered) {
        placeFilter.$or = [
          { visibility: { $in: ['public', 'registered-only'] } },
          { visibility: { $exists: false } },
          { visibility: null },
        ];
      } else {
        placeFilter.$or = [
          { visibility: 'public' },
          { visibility: { $exists: false } },
          { visibility: null },
        ];
      }
    }

    const [places, nodes, edges, overlays] = await Promise.all([
      Place.find(placeFilter).sort({ level: 1, order: 1, name: 1 }).lean(),
      MapNode.find({ event: event._id }).sort({ level: 1 }).lean(),
      MapEdge.find({ event: event._id }).lean(),
      MapOverlay.find({ event: event._id }).sort({ level: 1 }).lean(),
    ]);

    res.json({
      success: true,
      data: {
        mapConfig: event.map || {
          center: { lat: 28.545, lng: 77.192 },
          zoom: 17,
          levels: [{ key: '0', label: 'Ground Floor', order: 0 }],
          defaultLevel: '0',
        },
        places,
        nodes,
        edges,
        overlays: overlays.map((o) => ({
          _id: o._id,
          name: o.name,
          level: o.level,
          bounds: o.bounds,
          opacity: o.opacity,
          imageUrl: `/api/events/${event._id}/map/overlays/${o._id}/image`,
        })),
        packVersion: event.packVersion || 1,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/events/:id/map/overlays/:overlayId/image (Authorized stream)
 */
export const getOverlayImage = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    const visible = await canViewEvent(req.user, event);
    if (!visible) return res.status(404).json({ success: false, message: 'Event not found' });

    const overlay = await MapOverlay.findOne({ _id: req.params.overlayId, event: event._id });
    if (!overlay) return res.status(404).json({ success: false, message: 'Overlay not found' });

    const filePath = path.join(STORAGE_DIR, path.basename(overlay.storageKey));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Overlay file missing on server' });
    }

    res.setHeader('Content-Type', overlay.mimeType || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

