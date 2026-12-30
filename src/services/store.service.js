const { randomUUID } = require("crypto");
const { getTenantPool, sanitizeDbName } = require("../db/tenantPoolManager");
const {
  DELIVERY_OPTIONS,
  PAYMENT_MODES,
  REQUEST_STATUSES,
} = require("../constants/store.constants");

const storeSchemaPromises = new Map();

async function getOrganizationPool(orgId) {
  if (!orgId) {
    const error = new Error("Organization ID is required");
    error.status = 400;
    throw error;
  }
  return getTenantPool(sanitizeDbName(`tenant_${orgId}`));
}

async function ensureSubcategorySchema(pool, orgId) {
  const tenantName = sanitizeDbName(`tenant_${orgId}`);
  if (!storeSchemaPromises.has(tenantName)) {
    const migration = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS store_subcategories (
          subcategory_id BIGINT NOT NULL AUTO_INCREMENT,
          category_id BIGINT NOT NULL,
          parent_subcategory_id BIGINT NULL,
          subcategory_name VARCHAR(150) NOT NULL,
          status ENUM('Active','Inactive') DEFAULT 'Active',
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (subcategory_id),
          UNIQUE KEY uk_store_subcategory_name (category_id, subcategory_name),
          KEY idx_store_subcategory_category (category_id),
          KEY idx_store_subcategory_parent (parent_subcategory_id),
          CONSTRAINT fk_store_subcategory_category
            FOREIGN KEY (category_id) REFERENCES store_categories (category_id)
            ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT fk_store_subcategory_parent
            FOREIGN KEY (parent_subcategory_id) REFERENCES store_subcategories (subcategory_id)
            ON DELETE CASCADE ON UPDATE CASCADE
        )
      `);

      const [subcategoryColumns] = await pool.execute(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_subcategories'
           AND COLUMN_NAME = 'parent_subcategory_id'`,
        [tenantName],
      );
      if (!subcategoryColumns.length) {
        await pool.query(
          "ALTER TABLE store_subcategories ADD COLUMN parent_subcategory_id BIGINT NULL AFTER category_id",
        );
      }

      const [subcategoryIndexes] = await pool.execute(
        `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_subcategories'
           AND INDEX_NAME = 'idx_store_subcategory_parent'`,
        [tenantName],
      );
      if (!subcategoryIndexes.length) {
        await pool.query(
          "ALTER TABLE store_subcategories ADD KEY idx_store_subcategory_parent (parent_subcategory_id)",
        );
      }

      const [subcategoryConstraints] = await pool.execute(
        `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_subcategories'
           AND CONSTRAINT_NAME = 'fk_store_subcategory_parent'`,
        [tenantName],
      );
      if (!subcategoryConstraints.length) {
        await pool.query(`
          ALTER TABLE store_subcategories
          ADD CONSTRAINT fk_store_subcategory_parent
          FOREIGN KEY (parent_subcategory_id) REFERENCES store_subcategories (subcategory_id)
          ON DELETE CASCADE ON UPDATE CASCADE
        `);
      }

      const [columns] = await pool.execute(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_products'
           AND COLUMN_NAME = 'subcategory_id'`,
        [tenantName],
      );
      if (!columns.length) {
        await pool.query(
          "ALTER TABLE store_products ADD COLUMN subcategory_id BIGINT NULL AFTER category_id",
        );
      }

      const [indexes] = await pool.execute(
        `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_products'
           AND INDEX_NAME = 'idx_store_product_subcategory'`,
        [tenantName],
      );
      if (!indexes.length) {
        await pool.query(
          "ALTER TABLE store_products ADD KEY idx_store_product_subcategory (subcategory_id)",
        );
      }

      const [constraints] = await pool.execute(
        `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_products'
           AND CONSTRAINT_NAME = 'fk_store_product_subcategory'`,
        [tenantName],
      );
      if (!constraints.length) {
        await pool.query(`
          ALTER TABLE store_products
          ADD CONSTRAINT fk_store_product_subcategory
          FOREIGN KEY (subcategory_id) REFERENCES store_subcategories (subcategory_id)
          ON DELETE SET NULL ON UPDATE CASCADE
        `);
      }

      const [offerColumns] = await pool.execute(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_products'
           AND COLUMN_NAME = 'offer_percentage'`,
        [tenantName],
      );
      if (!offerColumns.length) {
        await pool.query(
          "ALTER TABLE store_products ADD COLUMN offer_percentage DECIMAL(5,2) NULL AFTER offer_price",
        );
      }

      await pool.query(`
        CREATE TABLE IF NOT EXISTS store_office_locations (
          location_id BIGINT NOT NULL AUTO_INCREMENT,
          location_name VARCHAR(150) NOT NULL,
          address TEXT NULL,
          status ENUM('Active','Inactive') DEFAULT 'Active',
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (location_id),
          UNIQUE KEY uk_store_office_location_name (location_name)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS store_product_locations (
          product_id BIGINT NOT NULL,
          location_id BIGINT NOT NULL,
          PRIMARY KEY (product_id, location_id),
          KEY idx_store_product_location_location (location_id),
          CONSTRAINT fk_store_product_location_product
            FOREIGN KEY (product_id) REFERENCES store_products (product_id)
            ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT fk_store_product_location_location
            FOREIGN KEY (location_id) REFERENCES store_office_locations (location_id)
            ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS store_delivery_configurations (
          configuration_id BIGINT NOT NULL AUTO_INCREMENT,
          configuration_name VARCHAR(150) NOT NULL,
          size_label VARCHAR(100) NOT NULL,
          pricing_mode ENUM('quantity','distance') NOT NULL DEFAULT 'quantity',
          office_address_charge DECIMAL(12,2) NULL,
          created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (configuration_id),
          KEY idx_store_delivery_configuration_name (configuration_name)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS store_delivery_configuration_bands (
          band_id BIGINT NOT NULL AUTO_INCREMENT,
          configuration_id BIGINT NOT NULL,
          min_items INT NULL,
          max_items INT NULL,
          max_distance_km DECIMAL(8,2) NULL,
          charge_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          PRIMARY KEY (band_id),
          UNIQUE KEY uk_store_delivery_band_min (configuration_id, min_items),
          CONSTRAINT fk_store_delivery_band_configuration
            FOREIGN KEY (configuration_id)
            REFERENCES store_delivery_configurations (configuration_id)
            ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `);

      const ensureColumn = async (tableName, columnName, definition) => {
        const [existingColumns] = await pool.execute(
          `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
          [tenantName, tableName, columnName],
        );
        if (!existingColumns.length) {
          await pool.query(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
        }
      };

      await ensureColumn(
        "store_products",
        "online_available",
        "TINYINT(1) NOT NULL DEFAULT 1",
      );
      await ensureColumn(
        "store_products",
        "delivery_rate_per_item_km",
        "DECIMAL(10,2) NOT NULL DEFAULT 0.00",
      );
      await ensureColumn(
        "store_products",
        "delivery_configuration_id",
        "BIGINT NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_origin_pincode",
        "CHAR(6) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_origin_state",
        "VARCHAR(100) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_pricing_mode",
        "ENUM('quantity','distance','distance_quantity','pincode_area','city_state_quantity','in_out_state_quantity') NULL",
      );
      await pool.query(
        `ALTER TABLE store_products
         MODIFY delivery_pricing_mode
           ENUM('quantity','distance','distance_quantity','pincode_area','city_state_quantity','in_out_state_quantity') NULL`,
      );
      await ensureColumn(
        "store_products",
        "delivery_office_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_over_max_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_remote_min_distance_km",
        "DECIMAL(8,2) NOT NULL DEFAULT 500.00",
      );
      await ensureColumn(
        "store_products",
        "delivery_same_city_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_nearby_city_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_other_district_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_other_state_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_products",
        "delivery_remote_charge",
        "DECIMAL(12,2) NULL",
      );
      await pool.query(`
        CREATE TABLE IF NOT EXISTS store_product_delivery_bands (
          band_id BIGINT NOT NULL AUTO_INCREMENT,
          product_id BIGINT NOT NULL,
          min_items INT NULL,
          max_items INT NULL,
          min_distance_km DECIMAL(8,2) NULL,
          max_distance_km DECIMAL(8,2) NULL,
          charge_amount DECIMAL(12,2) NOT NULL,
          PRIMARY KEY (band_id),
          KEY idx_store_product_delivery_band (product_id, band_id),
          CONSTRAINT fk_store_product_delivery_band_product
            FOREIGN KEY (product_id) REFERENCES store_products (product_id)
            ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
      `);
      await ensureColumn(
        "store_product_delivery_bands",
        "min_distance_km",
        "DECIMAL(8,2) NULL",
      );
      await ensureColumn(
        "store_product_delivery_bands",
        "delivery_city",
        "VARCHAR(100) NULL",
      );
      await ensureColumn(
        "store_product_delivery_bands",
        "delivery_state",
        "VARCHAR(100) NULL",
      );
      await ensureColumn(
        "store_delivery_configurations",
        "pricing_mode",
        "ENUM('quantity','distance') NOT NULL DEFAULT 'quantity'",
      );
      await ensureColumn(
        "store_delivery_configurations",
        "office_address_charge",
        "DECIMAL(12,2) NULL",
      );
      await ensureColumn(
        "store_delivery_configuration_bands",
        "max_distance_km",
        "DECIMAL(8,2) NULL",
      );
      await pool.query(
        "ALTER TABLE store_delivery_configuration_bands MODIFY min_items INT NULL",
      );
      await ensureColumn(
        "store_products",
        "payment_scanner_image",
        "VARCHAR(500) NULL",
      );
      await ensureColumn(
        "store_products",
        "gst_applicable",
        "TINYINT(1) NOT NULL DEFAULT 0",
      );
      await ensureColumn("store_products", "gst_percentage", "DECIMAL(5,2) NULL");

      await ensureColumn("store_purchase_requests", "store_location_id", "BIGINT NULL");
      await ensureColumn(
        "store_purchase_requests",
        "delivery_distance_km",
        "DECIMAL(10,2) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_charge",
        "DECIMAL(12,2) NOT NULL DEFAULT 0.00",
      );
      await ensureColumn(
        "store_purchase_requests",
        "gst_amount",
        "DECIMAL(12,2) NOT NULL DEFAULT 0.00",
      );
      await ensureColumn(
        "store_purchase_requests",
        "payment_screenshot_path",
        "VARCHAR(500) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_city",
        "VARCHAR(100) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_state",
        "VARCHAR(100) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_pincode",
        "VARCHAR(10) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_estimate_days",
        "SMALLINT UNSIGNED NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_provider",
        "VARCHAR(150) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_tracking_reference",
        "VARCHAR(150) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_tracking_url",
        "VARCHAR(500) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivery_note",
        "TEXT NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivered_by",
        "VARCHAR(100) NULL",
      );
      await ensureColumn(
        "store_purchase_requests",
        "delivered_at",
        "TIMESTAMP NULL",
      );
      const [requestStatusColumns] = await pool.execute(
        `SELECT COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLLATION_NAME,
                COLUMN_COMMENT
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_purchase_requests'
           AND COLUMN_NAME = 'request_status'`,
        [tenantName],
      );
      const requestStatusColumn = requestStatusColumns[0];
      if (!requestStatusColumn) {
        throw new Error(
          "store_purchase_requests.request_status column was not found.",
        );
      }
      if (/^enum\(/i.test(requestStatusColumn.COLUMN_TYPE)) {
        const statusValues = Array.from(
          requestStatusColumn.COLUMN_TYPE.matchAll(/'((?:''|[^'])*)'/g),
          (match) => match[1].replace(/''/g, "'"),
        );
        if (!statusValues.includes("Delivered")) {
          statusValues.push("Delivered");
          const enumValues = statusValues
            .map((value) => `'${value.replace(/'/g, "''")}'`)
            .join(",");
          const collation = requestStatusColumn.COLLATION_NAME;
          if (collation && !/^[a-zA-Z0-9_]+$/.test(collation)) {
            throw new Error("Invalid request status collation in the tenant schema.");
          }
          const nullable =
            requestStatusColumn.IS_NULLABLE === "YES" ? "NULL" : "NOT NULL";
          const defaultValue =
            requestStatusColumn.COLUMN_DEFAULT === null
              ? requestStatusColumn.IS_NULLABLE === "YES"
                ? " DEFAULT NULL"
                : ""
              : ` DEFAULT '${String(requestStatusColumn.COLUMN_DEFAULT).replace(/'/g, "''")}'`;
          const comment = requestStatusColumn.COLUMN_COMMENT
            ? ` COMMENT '${String(requestStatusColumn.COLUMN_COMMENT).replace(/'/g, "''")}'`
            : "";
          await pool.query(`
            ALTER TABLE store_purchase_requests
            MODIFY COLUMN request_status ENUM(${enumValues})
            ${collation ? `COLLATE ${collation}` : ""}
            ${nullable}${defaultValue}${comment}
          `);
        }
      }
      await ensureColumn(
        "store_purchase_request_items",
        "gst_percentage",
        "DECIMAL(5,2) NULL",
      );
      await ensureColumn(
        "store_purchase_request_items",
        "gst_amount",
        "DECIMAL(12,2) NOT NULL DEFAULT 0.00",
      );
      await ensureColumn(
        "store_purchase_request_items",
        "delivery_rate_per_item_km",
        "DECIMAL(10,2) NULL",
      );

      const [legacyProductBands] = await pool.query(`
        SELECT p.product_id AS productId,
               c.pricing_mode AS pricingMode,
               c.office_address_charge AS officeAddressCharge,
               b.min_items AS minItems, b.max_items AS maxItems,
               b.max_distance_km AS maxDistanceKm,
               b.charge_amount AS charge
        FROM store_products p
        JOIN store_delivery_configurations c
          ON c.configuration_id = p.delivery_configuration_id
        LEFT JOIN store_delivery_configuration_bands b
          ON b.configuration_id = c.configuration_id
        WHERE p.delivery_configuration_id IS NOT NULL
          AND p.delivery_pricing_mode IS NULL
        ORDER BY p.product_id, b.band_id
      `);
      if (legacyProductBands.length) {
        const legacyProducts = new Map();
        for (const row of legacyProductBands) {
          const productId = Number(row.productId);
          const product = legacyProducts.get(productId) || {
            pricingMode: row.pricingMode,
            officeAddressCharge: row.officeAddressCharge,
            bands: [],
          };
          if (row.charge !== null) {
            product.bands.push(row);
          }
          legacyProducts.set(productId, product);
        }
        for (const [productId, product] of legacyProducts) {
          const lastDistanceBand =
            product.pricingMode === "distance"
              ? product.bands[product.bands.length - 1]
              : null;
          await pool.execute(
            `UPDATE store_products
             SET delivery_pricing_mode = ?, delivery_office_charge = ?,
                 delivery_over_max_charge = ?
             WHERE product_id = ? AND delivery_pricing_mode IS NULL`,
            [
              product.pricingMode,
              product.officeAddressCharge,
              lastDistanceBand?.maxDistanceKm === null
                ? lastDistanceBand.charge
                : null,
              productId,
            ],
          );
          let previousDistanceLimit = 0;
          for (const band of product.bands) {
            const minDistanceKm =
              product.pricingMode === "distance" ? previousDistanceLimit : null;
            await pool.execute(
              `INSERT INTO store_product_delivery_bands
               (product_id, min_items, max_items, min_distance_km,
                max_distance_km, charge_amount)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                productId,
                band.minItems,
                band.maxItems,
                minDistanceKm,
                band.maxDistanceKm,
                band.charge,
              ],
            );
            if (
              product.pricingMode === "distance" &&
              band.maxDistanceKm !== null
            ) {
              previousDistanceLimit = Number(band.maxDistanceKm);
            }
          }
        }
      }

      const [locationConstraints] = await pool.execute(
        `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'store_purchase_requests'
           AND CONSTRAINT_NAME = 'fk_store_request_location'`,
        [tenantName],
      );
      if (!locationConstraints.length) {
        await pool.query(`
          ALTER TABLE store_purchase_requests
          ADD CONSTRAINT fk_store_request_location
          FOREIGN KEY (store_location_id) REFERENCES store_office_locations (location_id)
          ON DELETE RESTRICT ON UPDATE CASCADE
        `);
      }
    })();
    storeSchemaPromises.set(tenantName, migration);
    migration.catch(() => storeSchemaPromises.delete(tenantName));
  }
  await storeSchemaPromises.get(tenantName);
}

function normalizeDeliveryDestination(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ");
}

function normalizeDeliveryZone(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function assertAffected(result, message) {
  if (!result.affectedRows) {
    const error = new Error(message);
    error.status = 404;
    throw error;
  }
}

function getEffectivePrice(product) {
  if (product.offerPrice !== null && product.offerPrice !== undefined) {
    return Number(product.offerPrice);
  }
  if (product.offerPercentage !== null && product.offerPercentage !== undefined) {
    return Math.round(
      ((Number(product.price) * (100 - Number(product.offerPercentage))) / 100 +
        Number.EPSILON) *
        100,
    ) / 100;
  }
  return Number(product.price);
}

async function getStoreLocations(orgId, includeInactive = false) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const [rows] = await pool.execute(
    `SELECT location_id AS id, location_name AS name, address, status
     FROM store_office_locations
     ${includeInactive ? "" : "WHERE status = 'Active'"}
     ORDER BY location_name`,
  );
  return rows;
}

async function saveStoreLocation(orgId, data, locationId) {
  const { name, address = null, status = "Active" } = data;
  const normalizedName = String(name || "").trim();
  if (!normalizedName || normalizedName.length > 150) {
    const error = new Error("A branch name of 1 to 150 characters is required");
    error.status = 400;
    throw error;
  }
  if (!["Active", "Inactive"].includes(status)) {
    const error = new Error("Invalid branch status");
    error.status = 400;
    throw error;
  }
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  if (locationId) {
    const [result] = await pool.execute(
      `UPDATE store_office_locations
       SET location_name = ?, address = ?, status = ?
       WHERE location_id = ?`,
      [normalizedName, address ? String(address).trim() : null, status, locationId],
    );
    if (!result.affectedRows) {
      const [existing] = await pool.execute(
        "SELECT location_id FROM store_office_locations WHERE location_id = ?",
        [locationId],
      );
      if (!existing.length) {
        const error = new Error("StorePro office location not found");
        error.status = 404;
        throw error;
      }
    }
    return { id: Number(locationId) };
  }
  const [result] = await pool.execute(
    `INSERT INTO store_office_locations (location_name, address, status)
     VALUES (?, ?, ?)`,
    [normalizedName, address ? String(address).trim() : null, status],
  );
  return { id: result.insertId };
}

async function deleteStoreLocation(orgId, locationId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const [productAssignments] = await pool.execute(
    "SELECT product_id FROM store_product_locations WHERE location_id = ? LIMIT 1",
    [locationId],
  );
  const [requests] = await pool.execute(
    "SELECT request_id FROM store_purchase_requests WHERE store_location_id = ? LIMIT 1",
    [locationId],
  );
  if (productAssignments.length || requests.length) {
    const error = new Error(
      "This branch is assigned to products or purchase requests. Set it inactive instead.",
    );
    error.status = 409;
    throw error;
  }
  const [result] = await pool.execute(
    "DELETE FROM store_office_locations WHERE location_id = ?",
    [locationId],
  );
  assertAffected(result, "StorePro office location not found");
}

async function getDeliveryConfigurations(orgId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const [configurations] = await pool.execute(
    `SELECT configuration_id AS id, configuration_name AS name,
            size_label AS sizeLabel, pricing_mode AS pricingMode,
            office_address_charge AS officeAddressCharge
     FROM store_delivery_configurations
     ORDER BY configuration_name, configuration_id`,
  );
  if (!configurations.length) return [];
  const configurationIds = configurations.map((configuration) => configuration.id);
  const [bands] = await pool.query(
    `SELECT band_id AS id, configuration_id AS configurationId,
            min_items AS minItems, max_items AS maxItems,
            max_distance_km AS maxDistanceKm,
            charge_amount AS charge
     FROM store_delivery_configuration_bands
     WHERE configuration_id IN (?)
     ORDER BY configuration_id,
              CASE WHEN max_distance_km IS NULL THEN 1 ELSE 0 END,
              max_distance_km, min_items, band_id`,
    [configurationIds],
  );
  const bandsByConfiguration = new Map();
  for (const band of bands) {
    const key = String(band.configurationId);
    const configurationBands = bandsByConfiguration.get(key) || [];
    configurationBands.push({
      id: Number(band.id),
      minItems: band.minItems === null ? null : Number(band.minItems),
      maxItems: band.maxItems === null ? null : Number(band.maxItems),
      maxDistanceKm:
        band.maxDistanceKm === null ? null : Number(band.maxDistanceKm),
      charge: Number(band.charge),
    });
    bandsByConfiguration.set(key, configurationBands);
  }
  return configurations.map((configuration) => ({
    id: Number(configuration.id),
    name: configuration.name,
    sizeLabel: configuration.sizeLabel,
    pricingMode: configuration.pricingMode,
    officeAddressCharge:
      configuration.officeAddressCharge === null
        ? null
        : Number(configuration.officeAddressCharge),
    bands: bandsByConfiguration.get(String(configuration.id)) || [],
  }));
}

async function saveDeliveryConfiguration(orgId, data, configurationId) {
  const name = String(data.name || "").trim();
  const sizeLabel = String(data.sizeLabel || "").trim();
  const pricingMode = data.pricingMode;
  const officeAddressCharge =
    data.officeAddressCharge === null ||
    data.officeAddressCharge === undefined ||
    String(data.officeAddressCharge).trim() === ""
      ? null
      : Math.round((Number(data.officeAddressCharge) + Number.EPSILON) * 100) /
        100;
  const bands = Array.isArray(data.bands)
    ? data.bands
        .map((band) => ({
          minItems:
            pricingMode === "quantity" ? Number(band.minItems) : null,
          maxItems:
            pricingMode === "quantity" &&
            band.maxItems !== null &&
            band.maxItems !== undefined &&
            String(band.maxItems).trim() !== ""
              ? Number(band.maxItems)
              : null,
          maxDistanceKm:
            pricingMode === "distance" &&
            band.maxDistanceKm !== null &&
            band.maxDistanceKm !== undefined &&
            String(band.maxDistanceKm).trim() !== ""
              ? Math.round((Number(band.maxDistanceKm) + Number.EPSILON) * 100) /
                100
              : null,
          charge:
            band.charge === null ||
            band.charge === undefined ||
            String(band.charge).trim() === ""
              ? Number.NaN
              : Number(band.charge),
        }))
        .sort((left, right) =>
          pricingMode === "distance"
            ? (left.maxDistanceKm ?? Number.POSITIVE_INFINITY) -
              (right.maxDistanceKm ?? Number.POSITIVE_INFINITY)
            : left.minItems - right.minItems,
        )
    : [];
  const isDistance = pricingMode === "distance";
  if (
    !name ||
    name.length > 150 ||
    !sizeLabel ||
    sizeLabel.length > 100 ||
    !["quantity", "distance"].includes(pricingMode) ||
    (isDistance &&
      (!Number.isFinite(officeAddressCharge) ||
        officeAddressCharge < 0 ||
        officeAddressCharge > 9999999999.99)) ||
    !bands.length ||
    bands.some(
      (band) =>
        (isDistance
          ? band.maxDistanceKm !== null &&
            (!Number.isFinite(band.maxDistanceKm) ||
              band.maxDistanceKm < 0 ||
              band.maxDistanceKm > 999999.99)
          : !Number.isSafeInteger(band.minItems) ||
            band.minItems < 1 ||
            band.minItems > 2147483647 ||
            (band.maxItems !== null &&
              (!Number.isSafeInteger(band.maxItems) ||
                band.maxItems < band.minItems ||
                band.maxItems > 2147483647))) ||
        !Number.isFinite(band.charge) ||
        band.charge < 0 ||
        band.charge > 9999999999.99,
    )
  ) {
    const error = new Error(
      "Enter a configuration name, size, valid pricing mode, and valid price bands",
    );
    error.status = 400;
    throw error;
  }
  if (isDistance) {
    if (
      bands.some(
        (band, index) =>
          band.maxDistanceKm === null
            ? index !== bands.length - 1
            : index < bands.length - 1 &&
              bands[index + 1].maxDistanceKm !== null &&
              band.maxDistanceKm >= bands[index + 1].maxDistanceKm,
      )
    ) {
      const error = new Error(
        "Distance band limits must increase; only the last band can have no upper limit",
      );
      error.status = 400;
      throw error;
    }
  } else if (
    bands[0].minItems !== 1 ||
    bands.some(
      (band, index) =>
        index < bands.length - 1 &&
        (band.maxItems === null ||
          bands[index + 1].minItems !== band.maxItems + 1),
    )
  ) {
    const error = new Error(
      "Item bands must start at quantity 1 and continue without gaps",
    );
    error.status = 400;
    throw error;
  }

  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    let id = configurationId ? Number(configurationId) : null;
    if (id !== null) {
      const [existing] = await connection.execute(
        "SELECT configuration_id FROM store_delivery_configurations WHERE configuration_id = ? FOR UPDATE",
        [id],
      );
      if (!existing.length) {
        const error = new Error("Delivery configuration not found");
        error.status = 404;
        throw error;
      }
      await connection.execute(
        `UPDATE store_delivery_configurations
         SET configuration_name = ?, size_label = ?, pricing_mode = ?,
             office_address_charge = ?
         WHERE configuration_id = ?`,
        [name, sizeLabel, pricingMode, isDistance ? officeAddressCharge : null, id],
      );
      await connection.execute(
        "DELETE FROM store_delivery_configuration_bands WHERE configuration_id = ?",
        [id],
      );
    } else {
      const [result] = await connection.execute(
        `INSERT INTO store_delivery_configurations
         (configuration_name, size_label, pricing_mode, office_address_charge)
         VALUES (?, ?, ?, ?)`,
        [name, sizeLabel, pricingMode, isDistance ? officeAddressCharge : null],
      );
      id = result.insertId;
    }
    for (const band of bands) {
      await connection.execute(
        `INSERT INTO store_delivery_configuration_bands
         (configuration_id, min_items, max_items, max_distance_km, charge_amount)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          band.minItems,
          band.maxItems,
          band.maxDistanceKm,
          band.charge.toFixed(2),
        ],
      );
    }
    await connection.commit();
    return { id: Number(id) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function getCategories(orgId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const [rows] = await pool.execute(
    `SELECT c.category_id AS id, c.category_name AS name,
            c.category_icon AS icon, c.description, c.status,
            COUNT(p.product_id) AS products
     FROM store_categories c
     LEFT JOIN store_products p ON p.category_id = c.category_id
     GROUP BY c.category_id
     ORDER BY c.category_name`,
  );
  const [subcategoryRows] = await pool.execute(
    `SELECT subcategory_id AS id, category_id AS categoryId,
            parent_subcategory_id AS parentSubcategoryId,
            subcategory_name AS name, status
     FROM store_subcategories
     ORDER BY subcategory_name`,
  );
  const subcategoriesById = new Map();
  const subcategoriesByCategory = new Map();
  for (const subcategory of subcategoryRows) {
    const categoryId = String(subcategory.categoryId);
    subcategory.nestedSubcategories = [];
    subcategoriesById.set(String(subcategory.id), subcategory);
    if (subcategory.parentSubcategoryId === null) {
      const categorySubcategories = subcategoriesByCategory.get(categoryId) || [];
      categorySubcategories.push(subcategory);
      subcategoriesByCategory.set(categoryId, categorySubcategories);
    }
  }
  for (const subcategory of subcategoryRows) {
    if (subcategory.parentSubcategoryId !== null) {
      const parent = subcategoriesById.get(String(subcategory.parentSubcategoryId));
      if (parent) parent.nestedSubcategories.push(subcategory);
    }
  }
  for (const category of rows) {
    category.subcategories = subcategoriesByCategory.get(String(category.id)) || [];
  }
  return rows;
}

async function saveCategory(orgId, data, categoryId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const {
    name,
    icon = null,
    description = null,
    status = "Active",
    subcategories = [],
  } = data;
  if (!name || !String(name).trim() || String(name).trim().length > 150) {
    const error = new Error("Category name is required");
    error.status = 400;
    throw error;
  }
  if (icon && String(icon).length > 50) {
    const error = new Error("Category icon must be 50 characters or fewer");
    error.status = 400;
    throw error;
  }
  if (!["Active", "Inactive"].includes(status)) {
    const error = new Error("Invalid category status");
    error.status = 400;
    throw error;
  }

  if (!Array.isArray(subcategories)) {
    const error = new Error("Subcategories must be a list");
    error.status = 400;
    throw error;
  }
  const normalizedSubcategories = subcategories.map((subcategory) => ({
    id: subcategory?.id ? Number(subcategory.id) : null,
    name: String(subcategory?.name || "").trim(),
    nestedSubcategories: Array.isArray(subcategory?.nestedSubcategories)
      ? subcategory.nestedSubcategories.map((nestedSubcategory) => ({
          id: nestedSubcategory?.id ? Number(nestedSubcategory.id) : null,
          name: String(nestedSubcategory?.name || "").trim(),
        }))
      : [],
  }));
  const allSubcategories = normalizedSubcategories.flatMap((subcategory) => [
    subcategory,
    ...subcategory.nestedSubcategories,
  ]);
  if (
    allSubcategories.some(
      (subcategory) =>
        !subcategory.name ||
        subcategory.name.length > 150 ||
        (subcategory.id !== null &&
          (!Number.isInteger(subcategory.id) || subcategory.id <= 0)),
    ) ||
    new Set(allSubcategories.map((subcategory) => subcategory.name.toLowerCase())).size !==
      allSubcategories.length
  ) {
    const error = new Error("Each subcategory must have a unique name of 1 to 150 characters");
    error.status = 400;
    throw error;
  }
  const submittedIds = allSubcategories
    .filter((subcategory) => subcategory.id !== null)
    .map((subcategory) => subcategory.id);
  if (new Set(submittedIds).size !== submittedIds.length) {
    const error = new Error("A subcategory can only appear once");
    error.status = 400;
    throw error;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    let savedCategoryId = categoryId ? Number(categoryId) : null;
    if (savedCategoryId) {
      const [existing] = await connection.execute(
        "SELECT category_id FROM store_categories WHERE category_id = ? FOR UPDATE",
        [savedCategoryId],
      );
      if (!existing.length) {
        const error = new Error("Category not found");
        error.status = 404;
        throw error;
      }
      await connection.execute(
        `UPDATE store_categories
         SET category_name = ?, category_icon = ?, description = ?, status = ?
         WHERE category_id = ?`,
        [String(name).trim(), icon, description, status, savedCategoryId],
      );
    } else {
      const [result] = await connection.execute(
        `INSERT INTO store_categories (category_name, category_icon, description, status)
         VALUES (?, ?, ?, ?)`,
        [String(name).trim(), icon, description, status],
      );
      savedCategoryId = result.insertId;
    }

    const [existingSubcategories] = await connection.execute(
      `SELECT subcategory_id, parent_subcategory_id
       FROM store_subcategories WHERE category_id = ? FOR UPDATE`,
      [savedCategoryId],
    );
    const existingRootIds = new Set(
      existingSubcategories
        .filter((subcategory) => subcategory.parent_subcategory_id === null)
        .map((subcategory) => Number(subcategory.subcategory_id)),
    );
    const existingNestedIds = new Set(
      existingSubcategories
        .filter((subcategory) => subcategory.parent_subcategory_id !== null)
        .map((subcategory) => Number(subcategory.subcategory_id)),
    );
    const providedRootIds = normalizedSubcategories
      .filter((subcategory) => subcategory.id !== null)
      .map((subcategory) => subcategory.id);
    const providedNestedIds = normalizedSubcategories.flatMap((subcategory) =>
      subcategory.nestedSubcategories
        .filter((nestedSubcategory) => nestedSubcategory.id !== null)
        .map((nestedSubcategory) => nestedSubcategory.id),
    );
    if (
      providedRootIds.some((id) => !existingRootIds.has(id)) ||
      providedNestedIds.some((id) => !existingNestedIds.has(id))
    ) {
      const error = new Error("A subcategory does not belong to this category");
      error.status = 400;
      throw error;
    }

    const retainedRootIds = [];
    const retainedNestedIds = [];
    for (const subcategory of normalizedSubcategories) {
      let parentId = subcategory.id;
      if (subcategory.id !== null) {
        await connection.execute(
          `UPDATE store_subcategories
           SET subcategory_name = ?, parent_subcategory_id = NULL
           WHERE subcategory_id = ? AND category_id = ?`,
          [subcategory.name, subcategory.id, savedCategoryId],
        );
      } else {
        const [result] = await connection.execute(
          `INSERT INTO store_subcategories
           (category_id, parent_subcategory_id, subcategory_name)
           VALUES (?, NULL, ?)`,
          [savedCategoryId, subcategory.name],
        );
        parentId = Number(result.insertId);
      }
      retainedRootIds.push(parentId);

      for (const nestedSubcategory of subcategory.nestedSubcategories) {
        if (nestedSubcategory.id !== null) {
          await connection.execute(
            `UPDATE store_subcategories
             SET subcategory_name = ?, parent_subcategory_id = ?
             WHERE subcategory_id = ? AND category_id = ?`,
            [
              nestedSubcategory.name,
              parentId,
              nestedSubcategory.id,
              savedCategoryId,
            ],
          );
          retainedNestedIds.push(nestedSubcategory.id);
        } else {
          const [result] = await connection.execute(
            `INSERT INTO store_subcategories
             (category_id, parent_subcategory_id, subcategory_name)
             VALUES (?, ?, ?)`,
            [savedCategoryId, parentId, nestedSubcategory.name],
          );
          retainedNestedIds.push(Number(result.insertId));
        }
      }
    }
    if (retainedNestedIds.length) {
      await connection.query(
        `DELETE FROM store_subcategories
         WHERE category_id = ? AND parent_subcategory_id IS NOT NULL
           AND subcategory_id NOT IN (?)`,
        [savedCategoryId, retainedNestedIds],
      );
    } else {
      await connection.execute(
        `DELETE FROM store_subcategories
         WHERE category_id = ? AND parent_subcategory_id IS NOT NULL`,
        [savedCategoryId],
      );
    }
    if (retainedRootIds.length) {
      await connection.query(
        `DELETE FROM store_subcategories
         WHERE category_id = ? AND parent_subcategory_id IS NULL
           AND subcategory_id NOT IN (?)`,
        [savedCategoryId, retainedRootIds],
      );
    } else {
      await connection.execute(
        `DELETE FROM store_subcategories
         WHERE category_id = ? AND parent_subcategory_id IS NULL`,
        [savedCategoryId],
      );
    }

    await connection.commit();
    return { id: Number(savedCategoryId) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function deleteCategory(orgId, categoryId) {
  const pool = await getOrganizationPool(orgId);
  const [result] = await pool.execute(
    "DELETE FROM store_categories WHERE category_id = ?",
    [categoryId],
  );
  assertAffected(result, "Category not found");
}

async function getProducts(orgId, includeInactive = false) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const [rows] = await pool.execute(
    `SELECT p.product_id AS id, p.category_id AS categoryId,
            COALESCE(parent_sc.subcategory_id, assigned_sc.subcategory_id) AS subcategoryId,
            CASE WHEN parent_sc.subcategory_id IS NULL THEN NULL
                 ELSE assigned_sc.subcategory_id END AS nestedSubcategoryId,
            c.category_name AS category,
            COALESCE(parent_sc.subcategory_name, assigned_sc.subcategory_name) AS subcategory,
            CASE WHEN parent_sc.subcategory_id IS NULL THEN NULL
                 ELSE assigned_sc.subcategory_name END AS nestedSubcategory,
            p.product_name AS name,
            p.description, p.price, p.offer_price AS offerPrice,
            p.offer_percentage AS offerPercentage,
            p.stock_quantity AS stock, p.status,
            p.online_available AS onlineAvailable,
            p.delivery_origin_pincode AS deliveryOriginPincode,
            p.delivery_origin_state AS deliveryOriginState,
            p.delivery_pricing_mode AS deliveryPricingMode,
            p.delivery_office_charge AS deliveryOfficeCharge,
            p.delivery_over_max_charge AS deliveryOverMaxCharge,
            p.delivery_remote_min_distance_km AS deliveryRemoteMinDistanceKm,
            p.delivery_same_city_charge AS deliverySameCityCharge,
            p.delivery_nearby_city_charge AS deliveryNearbyCityCharge,
            p.delivery_other_district_charge AS deliveryOtherDistrictCharge,
            p.delivery_other_state_charge AS deliveryOtherStateCharge,
            p.delivery_remote_charge AS deliveryRemoteCharge,
            p.payment_scanner_image AS paymentScannerImage,
            p.gst_applicable AS gstApplicable,
            p.gst_percentage AS gstPercentage
     FROM store_products p
     JOIN store_categories c ON c.category_id = p.category_id
     LEFT JOIN store_subcategories assigned_sc
       ON assigned_sc.subcategory_id = p.subcategory_id
     LEFT JOIN store_subcategories parent_sc
       ON parent_sc.subcategory_id = assigned_sc.parent_subcategory_id
     ${includeInactive ? "" : "WHERE p.status = 'Active' AND c.status = 'Active'"}
     ORDER BY p.created_at DESC`,
  );
  for (const product of rows) {
    product.effectivePrice = getEffectivePrice(product);
  }
  if (rows.length) {
    const productIds = rows.map((product) => product.id);
    const [images] = await pool.query(
      `SELECT product_id AS productId, image_path AS path, is_primary AS isPrimary
       FROM store_product_images
       WHERE product_id IN (?)
       ORDER BY is_primary DESC, image_id`,
      [productIds],
    );
    const imagesByProduct = new Map();
    for (const image of images) {
      const productId = String(image.productId);
      const productImages = imagesByProduct.get(productId) || [];
      productImages.push(image.path);
      imagesByProduct.set(productId, productImages);
    }
    for (const product of rows) {
      product.images = imagesByProduct.get(String(product.id)) || [];
      product.image = product.images[0] || null;
      product.onlineAvailable = Number(product.onlineAvailable) === 1;
      product.deliveryOriginPincode =
        product.deliveryOriginPincode === null
          ? null
          : String(product.deliveryOriginPincode).trim();
      product.deliveryOfficeCharge =
        product.deliveryOfficeCharge === null
          ? null
          : Number(product.deliveryOfficeCharge);
      product.deliveryOverMaxCharge =
        product.deliveryOverMaxCharge === null
          ? null
          : Number(product.deliveryOverMaxCharge);
      product.deliveryRemoteMinDistanceKm =
        Number(product.deliveryRemoteMinDistanceKm) || 500;
      product.deliverySameCityCharge =
        product.deliverySameCityCharge === null
          ? null
          : Number(product.deliverySameCityCharge);
      product.deliveryNearbyCityCharge =
        product.deliveryNearbyCityCharge === null
          ? null
          : Number(product.deliveryNearbyCityCharge);
      product.deliveryOtherDistrictCharge =
        product.deliveryOtherDistrictCharge === null
          ? null
          : Number(product.deliveryOtherDistrictCharge);
      product.deliveryOtherStateCharge =
        product.deliveryOtherStateCharge === null
          ? null
          : Number(product.deliveryOtherStateCharge);
      product.deliveryRemoteCharge =
        product.deliveryRemoteCharge === null
          ? null
          : Number(product.deliveryRemoteCharge);
      product.gstApplicable = Number(product.gstApplicable) === 1;
      product.gstPercentage =
        product.gstPercentage === null ? null : Number(product.gstPercentage);
    }
    const [deliveryBands] = await pool.query(
      `SELECT product_id AS productId, min_items AS minItems,
              max_items AS maxItems, max_distance_km AS maxDistanceKm,
              min_distance_km AS minDistanceKm,
              delivery_city AS deliveryCity,
              delivery_state AS deliveryState,
              charge_amount AS charge
       FROM store_product_delivery_bands
       WHERE product_id IN (?)
       ORDER BY product_id,
                CASE WHEN max_distance_km IS NULL THEN 1 ELSE 0 END,
                max_distance_km, min_items, band_id`,
      [productIds],
    );
    const bandsByProduct = new Map();
    for (const band of deliveryBands) {
      const key = String(band.productId);
      const productBands = bandsByProduct.get(key) || [];
      productBands.push({
        minItems: band.minItems === null ? null : Number(band.minItems),
        maxItems: band.maxItems === null ? null : Number(band.maxItems),
        maxDistanceKm:
          band.maxDistanceKm === null ? null : Number(band.maxDistanceKm),
        minDistanceKm:
          band.minDistanceKm === null ? null : Number(band.minDistanceKm),
        deliveryCity: band.deliveryCity,
        deliveryState: band.deliveryState,
        charge: Number(band.charge),
      });
      bandsByProduct.set(key, productBands);
    }
    for (const product of rows) {
      product.deliveryBands = bandsByProduct.get(String(product.id)) || [];
    }
    const [locations] = await pool.query(
      `SELECT pl.product_id AS productId, l.location_id AS id,
              l.location_name AS name
       FROM store_product_locations pl
       JOIN store_office_locations l ON l.location_id = pl.location_id
       WHERE pl.product_id IN (?) AND l.status = 'Active'
       ORDER BY l.location_name`,
      [productIds],
    );
    const locationsByProduct = new Map();
    for (const location of locations) {
      const productId = String(location.productId);
      const productLocations = locationsByProduct.get(productId) || [];
      productLocations.push({ id: location.id, name: location.name });
      locationsByProduct.set(productId, productLocations);
    }
    for (const product of rows) {
      product.locations = locationsByProduct.get(String(product.id)) || [];
      product.locationIds = product.locations.map((location) => location.id);
    }
  }
  return rows;
}

async function saveProduct(orgId, data, actorId, productId) {
  const {
    name,
    categoryId,
    subcategoryId = null,
    nestedSubcategoryId = null,
    description = null,
    price,
    offerPrice = null,
    offerPercentage = null,
    stock = 0,
    status = "Active",
    locationIds = [],
    onlineAvailable = true,
    deliveryPricingMode = null,
    deliveryOriginState = null,
    deliveryBands = [],
    deliveryOverMaxCharge = null,
    deliveryOriginPincode = null,
    paymentScannerImage,
    gstApplicable = false,
    gstPercentage = null,
    image,
    images,
  } = data;
  const imagesToSave =
    images !== undefined
      ? images
      : image !== undefined
        ? image
          ? [image]
          : []
        : null;
  const normalizedLocationIds = Array.isArray(locationIds)
    ? [...new Set(locationIds.map(Number))]
    : null;
  const normalizedOnlineAvailable =
    onlineAvailable === true || onlineAvailable === 1 || onlineAvailable === "1";
  const normalizedDeliveryPricingMode =
    deliveryPricingMode === null || deliveryPricingMode === ""
      ? null
      : deliveryPricingMode;
  const normalizedDeliveryOriginPincode =
    deliveryOriginPincode === null ||
    deliveryOriginPincode === undefined ||
    deliveryOriginPincode === ""
      ? null
      : String(deliveryOriginPincode).trim();
  const normalizedDeliveryOriginState =
    deliveryOriginState === null ||
    deliveryOriginState === undefined ||
    deliveryOriginState === ""
      ? null
      : String(deliveryOriginState).trim();
  const normalizedGstApplicable =
    gstApplicable === true || gstApplicable === 1 || gstApplicable === "1";
  const normalizeCharge = (value) =>
    value === null || value === undefined || value === ""
      ? null
      : Number(value);
  const normalizedDeliveryOverMaxCharge = normalizeCharge(deliveryOverMaxCharge);
  const normalizedDeliveryBands = Array.isArray(deliveryBands)
    ? deliveryBands.map((band) => ({
        minItems:
          ["quantity", "distance_quantity", "city_state_quantity", "in_out_state_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? Number(band.minItems)
            : null,
        maxItems:
          ["quantity", "distance_quantity", "city_state_quantity", "in_out_state_quantity"].includes(
            normalizedDeliveryPricingMode,
          ) &&
          band.maxItems !== null &&
          band.maxItems !== undefined &&
          String(band.maxItems).trim() !== ""
            ? Number(band.maxItems)
            : null,
        deliveryCity:
          ["city_state_quantity", "in_out_state_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? String(band.deliveryCity || "").trim()
            : null,
        deliveryState:
          ["city_state_quantity", "in_out_state_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? String(band.deliveryState || "").trim()
            : null,
        minDistanceKm:
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? Number(band.minDistanceKm)
            : null,
        maxDistanceKm:
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? Number(band.maxDistanceKm)
            : null,
        charge: Number(band.charge),
      }))
    : null;
  const paymentScannerImageProvided =
    Object.prototype.hasOwnProperty.call(data, "paymentScannerImage");
  const normalizedPaymentScannerImage =
    paymentScannerImage === null ||
    paymentScannerImage === undefined ||
    paymentScannerImage === ""
      ? null
      : paymentScannerImage;
  const normalizedGstPercentage =
    gstPercentage === null || gstPercentage === "" ? null : Number(gstPercentage);
  const normalizedSubcategoryId =
    subcategoryId === null || subcategoryId === ""
      ? null
      : Number(subcategoryId);
  const normalizedNestedSubcategoryId =
    nestedSubcategoryId === null || nestedSubcategoryId === ""
      ? null
      : Number(nestedSubcategoryId);
  if (
    !name ||
    !String(name).trim() ||
    String(name).trim().length > 200 ||
    !Number.isInteger(Number(categoryId)) ||
    Number(categoryId) <= 0 ||
    (normalizedSubcategoryId !== null &&
      (!Number.isInteger(normalizedSubcategoryId) || normalizedSubcategoryId <= 0)) ||
    (normalizedNestedSubcategoryId !== null &&
      (!Number.isInteger(normalizedNestedSubcategoryId) ||
        normalizedNestedSubcategoryId <= 0 ||
        normalizedSubcategoryId === null)) ||
    !Number.isFinite(Number(price)) ||
    Number(price) <= 0 ||
    !Number.isInteger(Number(stock)) ||
    Number(stock) < 0
  ) {
    const error = new Error("Valid name, category, price, and stock are required");
    error.status = 400;
    throw error;
  }
  if (
    !normalizedLocationIds ||
    normalizedLocationIds.some(
      (locationId) => !Number.isInteger(locationId) || locationId <= 0,
    ) ||
    (!normalizedOnlineAvailable && normalizedLocationIds.length === 0) ||
    (normalizedOnlineAvailable &&
      !["city_state_quantity", "in_out_state_quantity"].includes(normalizedDeliveryPricingMode)) ||
    (normalizedOnlineAvailable &&
      normalizedDeliveryPricingMode === "in_out_state_quantity" &&
      (!normalizedDeliveryOriginState ||
        normalizedDeliveryOriginState.length > 100 ||
        !normalizedDeliveryBands?.length ||
        normalizedDeliveryBands.some(
          (band) =>
            !["in_state", "out_of_state"].includes(normalizeDeliveryZone(band.deliveryState)) ||
           !Number.isSafeInteger(band.minItems) ||
           band.minItems < 1 ||
           (band.maxItems !== null &&
             (!Number.isSafeInteger(band.maxItems) ||
               band.maxItems < band.minItems)) ||
            !Number.isFinite(band.charge) ||
            band.charge < 0,
        ))) ||
    (normalizedOnlineAvailable &&
      ["distance", "distance_quantity"].includes(
        normalizedDeliveryPricingMode,
      ) &&
      !normalizedDeliveryOriginPincode) ||
    (normalizedDeliveryOriginPincode !== null &&
      !/^\d{6}$/.test(normalizedDeliveryOriginPincode)) ||
    (normalizedOnlineAvailable &&
      normalizedDeliveryPricingMode === "quantity" &&
      (normalizedDeliveryBands?.length !== 1 ||
        normalizedDeliveryBands[0]?.minItems !== 1 ||
        normalizedDeliveryBands[0]?.maxItems !== null ||
        normalizedDeliveryBands.some(
          (band) =>
            !Number.isSafeInteger(band.minItems) ||
            band.minItems < 1 ||
            (band.maxItems !== null &&
              (!Number.isSafeInteger(band.maxItems) ||
                band.maxItems < band.minItems)) ||
            !Number.isFinite(band.charge) ||
            band.charge < 0,
        ))) ||
    (normalizedOnlineAvailable &&
      normalizedDeliveryPricingMode === "distance" &&
      (!normalizedDeliveryBands?.length ||
        normalizedDeliveryBands.some(
          (band) =>
            !Number.isFinite(band.minDistanceKm) ||
            band.minDistanceKm < 0 ||
            !Number.isFinite(band.maxDistanceKm) ||
            band.maxDistanceKm <= band.minDistanceKm ||
            !Number.isFinite(band.charge) ||
            band.charge < 0,
        ) ||
        !Number.isFinite(normalizedDeliveryOverMaxCharge) ||
        normalizedDeliveryOverMaxCharge < 0)) ||
    (normalizedOnlineAvailable &&
      normalizedDeliveryPricingMode === "distance_quantity" &&
      (!normalizedDeliveryBands?.length ||
        normalizedDeliveryBands.some(
          (band) =>
            !Number.isSafeInteger(band.minItems) ||
            band.minItems < 1 ||
            (band.maxItems !== null &&
              (!Number.isSafeInteger(band.maxItems) ||
                band.maxItems < band.minItems)) ||
            !Number.isFinite(band.minDistanceKm) ||
            band.minDistanceKm < 0 ||
            !Number.isFinite(band.maxDistanceKm) ||
            band.maxDistanceKm <= band.minDistanceKm ||
            !Number.isFinite(band.charge) ||
            band.charge < 0,
        ) ||
        !Number.isFinite(normalizedDeliveryOverMaxCharge) ||
        normalizedDeliveryOverMaxCharge < 0)) ||
    (normalizedOnlineAvailable &&
      normalizedDeliveryPricingMode === "city_state_quantity" &&
      (!normalizedDeliveryBands?.length ||
        normalizedDeliveryBands.some(
          (band) =>
            !Number.isSafeInteger(band.minItems) ||
            band.minItems < 1 ||
            (band.maxItems !== null &&
              (!Number.isSafeInteger(band.maxItems) ||
                band.maxItems < band.minItems)) ||
            !band.deliveryCity ||
            band.deliveryCity.length > 100 ||
            !band.deliveryState ||
            band.deliveryState.length > 100 ||
            !Number.isFinite(band.charge) ||
            band.charge < 0,
        ))) ||
    (paymentScannerImageProvided &&
      normalizedPaymentScannerImage !== null &&
      (typeof normalizedPaymentScannerImage !== "string" ||
        !normalizedPaymentScannerImage.trim() ||
        normalizedPaymentScannerImage.length > 500)) ||
    (normalizedGstApplicable &&
      (!Number.isFinite(normalizedGstPercentage) ||
        normalizedGstPercentage < 0 ||
        normalizedGstPercentage > 100)) ||
    (imagesToSave &&
      (!Array.isArray(imagesToSave) ||
        imagesToSave.length > 5 ||
        imagesToSave.some(
          (imagePath) =>
            typeof imagePath !== "string" ||
            !imagePath.trim() ||
            imagePath.length > 500,
        )))
  ) {
    const error = new Error(
      "Select online ordering or at least one branch, and enter valid GST settings",
    );
    error.status = 400;
    throw error;
  }
  if (
    normalizedOnlineAvailable &&
    normalizedDeliveryPricingMode === "in_out_state_quantity"
  ) {
    const bandsByZone = new Map();
    for (const band of normalizedDeliveryBands) {
      const zone = normalizeDeliveryZone(band.deliveryState);
      const zoneBands = bandsByZone.get(zone) || [];
      zoneBands.push(band);
      bandsByZone.set(zone, zoneBands);
    }
    const invalidZone = ["in_state", "out_of_state"].some((zone) => {
      const zoneBands = bandsByZone.get(zone) || [];
      if (!zoneBands.length) return true;
      zoneBands.sort((left, right) => left.minItems - right.minItems);
      return (
        zoneBands[0].minItems !== 1 ||
        zoneBands[zoneBands.length - 1].maxItems !== null ||
        zoneBands.some(
          (band, index) =>
            index < zoneBands.length - 1 &&
            (band.maxItems === null ||
              zoneBands[index + 1].minItems !== band.maxItems + 1),
        )
      );
    });
    if (invalidZone) {
      const error = new Error(
        "Each in-state and out-of-state quantity rate needs bands starting at 1, without gaps, and ending unlimited",
      );
      error.status = 400;
      throw error;
    }
  }
  if (
    normalizedOnlineAvailable &&
    normalizedDeliveryPricingMode === "city_state_quantity"
  ) {
    const destinationBands = new Map();
    for (const band of normalizedDeliveryBands) {
      const destinationKey = `${normalizeDeliveryDestination(
        band.deliveryCity,
      )}|${normalizeDeliveryDestination(band.deliveryState)}`;
      const group = destinationBands.get(destinationKey) || [];
      group.push(band);
      destinationBands.set(destinationKey, group);
    }
    const invalidDestination = [...destinationBands.values()].some((bands) => {
      bands.sort((left, right) => left.minItems - right.minItems);
      return (
        bands[0].minItems !== 1 ||
        bands[bands.length - 1].maxItems !== null ||
        bands.some(
          (band, index) =>
            index < bands.length - 1 &&
            (band.maxItems === null ||
              bands[index + 1].minItems !== band.maxItems + 1),
        )
      );
    });
    if (invalidDestination) {
      const error = new Error(
        "Each city/state destination needs quantity bands starting at 1, without gaps, and ending unlimited",
      );
      error.status = 400;
      throw error;
    }
  }
  if (
    normalizedOnlineAvailable &&
    normalizedDeliveryPricingMode === "quantity" &&
    (normalizedDeliveryBands[0].minItems !== 1 ||
      normalizedDeliveryBands[normalizedDeliveryBands.length - 1].maxItems !==
        null ||
      normalizedDeliveryBands.some(
        (band, index) =>
          index < normalizedDeliveryBands.length - 1 &&
          (band.maxItems === null ||
            normalizedDeliveryBands[index + 1].minItems !==
              band.maxItems + 1),
      ))
  ) {
    const error = new Error(
      "Quantity bands must start at 1, continue without gaps, and end with an unlimited band",
    );
    error.status = 400;
    throw error;
  }
  if (
    normalizedOnlineAvailable &&
    normalizedDeliveryPricingMode === "distance" &&
    (normalizedDeliveryBands[0].minDistanceKm !== 0 ||
      normalizedDeliveryBands[normalizedDeliveryBands.length - 1]
        .maxDistanceKm === null ||
      normalizedDeliveryBands.some(
        (band, index) =>
          index < normalizedDeliveryBands.length - 1 &&
          (band.maxDistanceKm !==
            normalizedDeliveryBands[index + 1].minDistanceKm ||
            band.maxDistanceKm >=
              normalizedDeliveryBands[index + 1].maxDistanceKm),
      ))
  ) {
    const error = new Error(
      "Distance bands must start at 0 km and continue without gaps or overlaps",
    );
    error.status = 400;
    throw error;
  }
  if (
    normalizedOnlineAvailable &&
    normalizedDeliveryPricingMode === "distance_quantity"
  ) {
    const distanceRanges = new Map();
    for (const band of normalizedDeliveryBands) {
      const key = `${band.minDistanceKm}:${band.maxDistanceKm}`;
      const range = distanceRanges.get(key) || {
        minDistanceKm: band.minDistanceKm,
        maxDistanceKm: band.maxDistanceKm,
        quantityBands: [],
      };
      range.quantityBands.push(band);
      distanceRanges.set(key, range);
    }
    const orderedRanges = [...distanceRanges.values()].sort(
      (left, right) => left.minDistanceKm - right.minDistanceKm,
    );
    const invalidMatrix =
      orderedRanges[0]?.minDistanceKm !== 0 ||
      orderedRanges.some((range, rangeIndex) => {
        const quantityBands = range.quantityBands.sort(
          (left, right) => left.minItems - right.minItems,
        );
        return (
          (rangeIndex > 0 &&
            (orderedRanges[rangeIndex - 1].maxDistanceKm !==
              range.minDistanceKm ||
              orderedRanges[rangeIndex - 1].maxDistanceKm <=
                orderedRanges[rangeIndex - 1].minDistanceKm)) ||
          quantityBands[0]?.minItems !== 1 ||
          quantityBands[quantityBands.length - 1]?.maxItems !== null ||
          quantityBands.some(
            (band, bandIndex) =>
              bandIndex < quantityBands.length - 1 &&
              (band.maxItems === null ||
                quantityBands[bandIndex + 1].minItems !== band.maxItems + 1),
          )
        );
      });
    if (invalidMatrix) {
      const error = new Error(
        "Each distance range must continue without gaps, and its quantity bands must start at 1 and end unlimited",
      );
      error.status = 400;
      throw error;
    }
  }
  if (
    offerPrice !== null &&
    offerPrice !== "" &&
    (!Number.isFinite(Number(offerPrice)) ||
      Number(offerPrice) < 0 ||
      Number(offerPrice) > Number(price))
  ) {
    const error = new Error("Offer price must be non-negative and no greater than the regular price");
    error.status = 400;
    throw error;
  }
  const normalizedOfferPercentage =
    offerPercentage === null || offerPercentage === ""
      ? null
      : Number(offerPercentage);
  if (
    (normalizedOfferPercentage !== null &&
      (!Number.isFinite(normalizedOfferPercentage) ||
        normalizedOfferPercentage < 0 ||
        normalizedOfferPercentage > 100)) ||
    (offerPrice !== null &&
      offerPrice !== "" &&
      normalizedOfferPercentage !== null)
  ) {
    const error = new Error(
      "Use either a fixed offer price or an offer percentage from 0 to 100",
    );
    error.status = 400;
    throw error;
  }
  if (!["Active", "Inactive"].includes(status)) {
    const error = new Error("Invalid product status");
    error.status = 400;
    throw error;
  }

  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (normalizedLocationIds.length) {
      const [availableLocations] = await connection.query(
        `SELECT location_id FROM store_office_locations
         WHERE location_id IN (?) AND status = 'Active'`,
        [normalizedLocationIds],
      );
      if (availableLocations.length !== normalizedLocationIds.length) {
        const error = new Error("Select only active StorePro office locations");
        error.status = 400;
        throw error;
      }
    }
    let savedSubcategoryId = normalizedSubcategoryId;
    if (normalizedNestedSubcategoryId !== null) {
      const [nestedSubcategory] = await connection.execute(
        `SELECT child.subcategory_id
         FROM store_subcategories child
         JOIN store_subcategories parent
           ON parent.subcategory_id = child.parent_subcategory_id
         WHERE child.subcategory_id = ? AND child.parent_subcategory_id = ?
           AND child.category_id = ? AND child.status = 'Active'
           AND parent.status = 'Active'`,
        [normalizedNestedSubcategoryId, normalizedSubcategoryId, categoryId],
      );
      if (!nestedSubcategory.length) {
        const error = new Error("Select a nested subcategory under the selected subcategory");
        error.status = 400;
        throw error;
      }
      savedSubcategoryId = normalizedNestedSubcategoryId;
    } else if (normalizedSubcategoryId !== null) {
      const [subcategory] = await connection.execute(
        `SELECT subcategory_id FROM store_subcategories
         WHERE subcategory_id = ? AND category_id = ?
           AND parent_subcategory_id IS NULL AND status = 'Active'`,
        [normalizedSubcategoryId, categoryId],
      );
      if (!subcategory.length) {
        const error = new Error("Select a subcategory under the selected category");
        error.status = 400;
        throw error;
      }
    }
    const normalizedOffer = offerPrice === "" ? null : offerPrice;
    let id = productId;
    if (productId) {
      const [existing] = await connection.execute(
        "SELECT product_id FROM store_products WHERE product_id = ? FOR UPDATE",
        [productId],
      );
      if (!existing.length) {
        const error = new Error("Product not found");
        error.status = 404;
        throw error;
      }
      await connection.execute(
        `UPDATE store_products
         SET category_id = ?, subcategory_id = ?, product_name = ?, description = ?, sku = NULL,
             price = ?, offer_price = ?, offer_percentage = ?, stock_quantity = ?, status = ?,
             online_available = ?,
             delivery_pricing_mode = ?, delivery_origin_pincode = ?,
             delivery_origin_state = ?,
             delivery_office_charge = ?, delivery_over_max_charge = ?,
             delivery_remote_min_distance_km = ?,
             delivery_same_city_charge = ?, delivery_nearby_city_charge = ?,
             delivery_other_district_charge = ?, delivery_other_state_charge = ?,
             delivery_remote_charge = ?,
             gst_applicable = ?,
             gst_percentage = ?, payment_scanner_image = CASE WHEN ? = 1 THEN ? ELSE payment_scanner_image END,
             updated_by = ?
         WHERE product_id = ?`,
        [
          categoryId,
          savedSubcategoryId,
          String(name).trim(),
          description,
          price,
          normalizedOffer,
          normalizedOfferPercentage,
          stock,
          status,
          normalizedOnlineAvailable ? 1 : 0,
          normalizedOnlineAvailable ? normalizedDeliveryPricingMode : null,
          normalizedOnlineAvailable &&
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? normalizedDeliveryOriginPincode
            : null,
          normalizedOnlineAvailable &&
          normalizedDeliveryPricingMode === "in_out_state_quantity"
            ? normalizedDeliveryOriginState
            : null,
          normalizedOnlineAvailable &&
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? 0
            : null,
          normalizedOnlineAvailable &&
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? normalizedDeliveryOverMaxCharge
            : null,
          500,
          null,
          null,
          null,
          null,
          null,
          normalizedGstApplicable ? 1 : 0,
          normalizedGstApplicable ? normalizedGstPercentage : null,
          paymentScannerImageProvided ? 1 : 0,
          normalizedPaymentScannerImage,
          actorId || null,
          productId,
        ],
      );
    } else {
      const [result] = await connection.execute(
        `INSERT INTO store_products
         (category_id, subcategory_id, product_name, description, sku, price, offer_price,
          offer_percentage, stock_quantity, status, online_available,
          delivery_pricing_mode, delivery_origin_pincode,
          delivery_origin_state,
          delivery_office_charge, delivery_over_max_charge,
          delivery_remote_min_distance_km, delivery_same_city_charge,
          delivery_nearby_city_charge, delivery_other_district_charge,
          delivery_other_state_charge, delivery_remote_charge, gst_applicable,
          gst_percentage, payment_scanner_image, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          categoryId,
          savedSubcategoryId,
          String(name).trim(),
          description,
          null,
          price,
          normalizedOffer,
          normalizedOfferPercentage,
          stock,
          status,
          normalizedOnlineAvailable ? 1 : 0,
          normalizedOnlineAvailable ? normalizedDeliveryPricingMode : null,
          normalizedOnlineAvailable &&
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? normalizedDeliveryOriginPincode
            : null,
          normalizedOnlineAvailable &&
          normalizedDeliveryPricingMode === "in_out_state_quantity"
            ? normalizedDeliveryOriginState
            : null,
          normalizedOnlineAvailable &&
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? 0
            : null,
          normalizedOnlineAvailable &&
          ["distance", "distance_quantity"].includes(
            normalizedDeliveryPricingMode,
          )
            ? normalizedDeliveryOverMaxCharge
            : null,
          500,
          null,
          null,
          null,
          null,
          null,
          normalizedGstApplicable ? 1 : 0,
          normalizedGstApplicable ? normalizedGstPercentage : null,
          normalizedPaymentScannerImage,
          actorId || null,
        ],
      );
      id = result.insertId;
    }

    await connection.execute(
      "DELETE FROM store_product_delivery_bands WHERE product_id = ?",
      [id],
    );
    if (normalizedOnlineAvailable) {
      for (const band of normalizedDeliveryBands) {
        await connection.execute(
          `INSERT INTO store_product_delivery_bands
           (product_id, min_items, max_items, min_distance_km,
            max_distance_km, delivery_city, delivery_state, charge_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            band.minItems,
            band.maxItems,
            band.minDistanceKm,
            band.maxDistanceKm,
            band.deliveryCity,
            band.deliveryState,
            band.charge.toFixed(2),
          ],
        );
      }
    }

    await connection.execute(
      "DELETE FROM store_product_locations WHERE product_id = ?",
      [id],
    );
    for (const locationId of normalizedLocationIds) {
      await connection.execute(
        "INSERT INTO store_product_locations (product_id, location_id) VALUES (?, ?)",
        [id, locationId],
      );
    }

    if (imagesToSave !== null) {
      await connection.execute(
        "DELETE FROM store_product_images WHERE product_id = ?",
        [id],
      );
      for (const [index, imagePath] of imagesToSave.entries()) {
        await connection.execute(
          `INSERT INTO store_product_images (product_id, image_path, is_primary)
           VALUES (?, ?, ?)`,
          [id, imagePath.trim(), index === 0 ? 1 : 0],
        );
      }
    }
    await connection.commit();
    return { id: Number(id) };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function applyCategoryPercentageOffer(orgId, categoryId, data, actorId) {
  const parsedCategoryId = Number(categoryId);
  const percentage = Number(data.percentage);
  const policy = data.policy;
  if (
    !Number.isInteger(parsedCategoryId) ||
    parsedCategoryId <= 0 ||
    !Number.isFinite(percentage) ||
    percentage <= 0 ||
    percentage > 100 ||
    !["replace_all", "only_without_offer"].includes(policy)
  ) {
    const error = new Error("Provide a percentage from 0 to 100 and a valid offer policy");
    error.status = 400;
    throw error;
  }

  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [categories] = await connection.execute(
      "SELECT category_id FROM store_categories WHERE category_id = ? FOR UPDATE",
      [parsedCategoryId],
    );
    if (!categories.length) {
      const error = new Error("Category not found");
      error.status = 404;
      throw error;
    }

    const offerCondition =
      policy === "only_without_offer"
        ? "AND offer_price IS NULL AND offer_percentage IS NULL"
        : "";
    const clearFixedOffer = policy === "replace_all" ? "offer_price = NULL, " : "";
    const [result] = await connection.execute(
      `UPDATE store_products
       SET ${clearFixedOffer}offer_percentage = ?, updated_by = ?
       WHERE category_id = ? ${offerCondition}`,
      [percentage, actorId || null, parsedCategoryId],
    );
    await connection.commit();
    return { updatedProducts: result.affectedRows };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function deleteProduct(orgId, productId) {
  const pool = await getOrganizationPool(orgId);
  const [result] = await pool.execute(
    "DELETE FROM store_products WHERE product_id = ?",
    [productId],
  );
  assertAffected(result, "Product not found");
}

async function getRequests(orgId, employeeId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const params = [];
  let where = "";
  if (employeeId) {
    where = "WHERE r.employee_id = ?";
    params.push(employeeId);
  }
  const [rows] = await pool.execute(
    `SELECT r.request_id AS id, r.request_code AS code,
            r.employee_id AS employeeId, r.total_items AS items,
            r.total_amount AS total, r.delivery_option AS delivery,
            r.delivery_address AS address, r.delivery_city AS city,
            r.delivery_state AS state,
            r.delivery_pincode AS pincode, r.payment_mode AS payment,
            r.delivery_distance_km AS deliveryDistanceKm,
            r.delivery_charge AS deliveryCharge, r.gst_amount AS gstAmount,
            l.location_name AS locationName,
            r.payment_status AS paymentStatus, r.request_status AS status,
            r.admin_remarks AS remarks, r.created_at AS createdAt
     FROM store_purchase_requests r
     LEFT JOIN store_office_locations l ON l.location_id = r.store_location_id
     ${where}
     ORDER BY r.created_at DESC`,
    params,
  );
  return rows;
}

async function getRequest(orgId, requestId, employeeId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const params = [requestId];
  const ownerFilter = employeeId ? " AND r.employee_id = ?" : "";
  if (employeeId) params.push(employeeId);
  const [rows] = await pool.execute(
    `SELECT r.request_id AS id, r.request_code AS code,
            r.employee_id AS employeeId, r.total_items AS itemCount,
            r.total_amount AS total, r.delivery_option AS delivery,
            r.delivery_address AS address, r.delivery_city AS city,
            r.delivery_state AS state,
            r.delivery_pincode AS pincode, r.payment_mode AS payment,
            r.payment_screenshot_path AS paymentScreenshot,
            r.delivery_distance_km AS deliveryDistanceKm,
            r.delivery_estimate_days AS deliveryEstimateDays,
            r.delivery_provider AS deliveryProvider,
            r.delivery_tracking_reference AS deliveryTrackingReference,
            r.delivery_tracking_url AS deliveryTrackingUrl,
            r.delivery_note AS deliveryNote,
            r.delivery_charge AS deliveryCharge, r.gst_amount AS gstAmount,
            l.location_name AS locationName,
            r.payment_status AS paymentStatus, r.request_status AS status,
            r.admin_remarks AS remarks, r.created_at AS createdAt,
            r.approved_at AS approvedAt, r.processed_at AS processedAt,
            r.delivered_at AS deliveredAt
     FROM store_purchase_requests r
     LEFT JOIN store_office_locations l ON l.location_id = r.store_location_id
     WHERE r.request_id = ?${ownerFilter}`,
    params,
  );
  return rows[0] || null;
}

async function getRequestItems(orgId, requestId) {
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const [rows] = await pool.execute(
    `SELECT i.item_id AS id, i.product_id AS productId, i.product_name AS name,
            i.quantity, i.unit_price AS price, i.total_price AS total,
            i.gst_percentage AS gstPercentage, i.gst_amount AS gstAmount
     FROM store_purchase_request_items i
     WHERE i.request_id = ? ORDER BY i.item_id`,
    [requestId],
  );
  return rows;
}

async function calculateConfiguredDeliveryCharge(
  database,
  lines,
  delivery,
  destinationCity,
  destinationState,
) {
  if (delivery === "Collect at Store" || delivery === "Office Address") {
    return { deliveryCharge: 0, distanceDetails: [] };
  }
  const productIds = [...new Set(lines.map((line) => Number(line.product_id)))];
  if (
    !productIds.length ||
    productIds.some((productId) => !Number.isSafeInteger(productId) || productId <= 0)
  ) {
    const error = new Error("A product in this order is invalid");
    error.status = 400;
    throw error;
  }
  const [bands] = await database.query(
    `SELECT product_id AS productId, min_items AS minItems,
            max_items AS maxItems, min_distance_km AS minDistanceKm,
            max_distance_km AS maxDistanceKm,
            delivery_city AS deliveryCity,
            delivery_state AS deliveryState,
            charge_amount AS charge
     FROM store_product_delivery_bands
     WHERE product_id IN (?)
     ORDER BY product_id,
              CASE WHEN max_distance_km IS NULL THEN 1 ELSE 0 END,
              max_distance_km, min_items, band_id`,
    [productIds],
  );
  const bandsByProduct = new Map();
  for (const band of bands) {
    const key = Number(band.productId);
    const productBands = bandsByProduct.get(key) || [];
    productBands.push(band);
    bandsByProduct.set(key, productBands);
  }
  const city = normalizeDeliveryDestination(destinationCity);
  const state = normalizeDeliveryDestination(destinationState);
  if (!state) {
    const error = new Error("Enter a state to calculate delivery pricing.");
    error.status = 400;
    throw error;
  }
  let cityStateTotal = 0;
  for (const line of lines) {
    const productName = line.product_name || line.productName;
    if (!["city_state_quantity", "in_out_state_quantity"].includes(line.deliveryPricingMode)) {
      const error = new Error(
        `Configure delivery rates for ${productName} before checkout.`,
      );
      error.status = 400;
      throw error;
    }
    const quantity = Number(line.quantity);
    const productBands = bandsByProduct.get(Number(line.product_id)) || [];
    let band;
    if (line.deliveryPricingMode === "in_out_state_quantity") {
      const originState = normalizeDeliveryDestination(line.deliveryOriginState);
      if (!originState) {
        const error = new Error(`Configure the origin state for ${productName} before checkout.`);
        error.status = 400;
        throw error;
      }
      const zone = originState === state ? "in_state" : "out_of_state";
      band = productBands.find(
        (candidate) =>
          normalizeDeliveryZone(candidate.deliveryState) === zone &&
          Number(candidate.minItems) <= quantity &&
          (candidate.maxItems === null ||
            Number(candidate.maxItems) >= quantity),
      );
    } else {
      band = productBands.find(
        (candidate) =>
          normalizeDeliveryDestination(candidate.deliveryCity) === city &&
          normalizeDeliveryDestination(candidate.deliveryState) === state &&
          Number(candidate.minItems) <= quantity &&
          (candidate.maxItems === null || Number(candidate.maxItems) >= quantity),
      );
    }
    if (!band || !Number.isFinite(Number(band.charge))) {
      const error = new Error(
        `No delivery rate is configured for ${productName} in ${destinationCity}, ${destinationState} for ${quantity} item(s). Ask the store administrator to configure it.`,
      );
      error.status = 400;
      throw error;
    }
    cityStateTotal += Number(band.charge);
  }
  return {
    deliveryCharge:
      Math.round((cityStateTotal + Number.EPSILON) * 100) / 100,
    distanceDetails: [],
  };

}

async function getDeliveryQuote(orgId, data) {
  const { items, delivery, city = null, state = null } = data || {};
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    !["Office Address", "New Address", "Collect at Store"].includes(delivery)
  ) {
    const error = new Error("Valid delivery items and option are required");
    error.status = 400;
    throw error;
  }
  const quantities = new Map();
  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    if (
      !Number.isSafeInteger(productId) ||
      productId <= 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      const error = new Error("Each item must have a valid product and quantity");
      error.status = 400;
      throw error;
    }
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }
  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const requestedIds = [...quantities.keys()];
  const [products] = await pool.query(
    `SELECT p.product_id AS productId, p.product_name AS productName,
            p.delivery_pricing_mode AS deliveryPricingMode,
            p.delivery_origin_pincode AS deliveryOriginPincode,
            p.delivery_origin_state AS deliveryOriginState,
            p.delivery_office_charge AS deliveryOfficeCharge,
            p.delivery_over_max_charge AS deliveryOverMaxCharge,
            p.delivery_remote_min_distance_km AS deliveryRemoteMinDistanceKm,
            p.delivery_same_city_charge AS deliverySameCityCharge,
            p.delivery_nearby_city_charge AS deliveryNearbyCityCharge,
            p.delivery_other_district_charge AS deliveryOtherDistrictCharge,
            p.delivery_other_state_charge AS deliveryOtherStateCharge,
            p.delivery_remote_charge AS deliveryRemoteCharge,
            p.online_available AS onlineAvailable
     FROM store_products p
     JOIN store_categories c ON c.category_id = p.category_id
     WHERE p.product_id IN (?) AND p.status = 'Active' AND c.status = 'Active'`,
    [requestedIds],
  );
  if (products.length !== requestedIds.length) {
    const error = new Error("One or more selected products are unavailable");
    error.status = 400;
    throw error;
  }
  if (
    delivery !== "Collect at Store" &&
    products.some((product) => Number(product.onlineAvailable) !== 1)
  ) {
    const error = new Error(
      "One or more selected products are not available for online delivery",
    );
    error.status = 400;
    throw error;
  }
  const lines = products.map((product) => ({
    product_id: Number(product.productId),
    product_name: product.productName,
    quantity: quantities.get(Number(product.productId)),
    deliveryPricingMode: product.deliveryPricingMode,
    deliveryOriginPincode: product.deliveryOriginPincode,
    deliveryOriginState: product.deliveryOriginState,
    deliveryOfficeCharge: product.deliveryOfficeCharge,
    deliveryOverMaxCharge: product.deliveryOverMaxCharge,
    deliveryRemoteMinDistanceKm: product.deliveryRemoteMinDistanceKm,
    deliverySameCityCharge: product.deliverySameCityCharge,
    deliveryNearbyCityCharge: product.deliveryNearbyCityCharge,
    deliveryOtherDistrictCharge: product.deliveryOtherDistrictCharge,
    deliveryOtherStateCharge: product.deliveryOtherStateCharge,
    deliveryRemoteCharge: product.deliveryRemoteCharge,
  }));
  return calculateConfiguredDeliveryCharge(
    pool,
    lines,
    delivery,
    city,
    state,
  );
}

async function createRequest(orgId, employeeId, data) {
  const {
    items,
    delivery,
    address = null,
    city = null,
    state = null,
    pincode = null,
    payment,
    locationId = null,
    paymentScreenshot = null,
    deliveryCharge: expectedDeliveryCharge,
  } = data;
  if (!employeeId) {
    const error = new Error("Employee ID is required");
    error.status = 400;
    throw error;
  }
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    !DELIVERY_OPTIONS.includes(delivery) ||
    !PAYMENT_MODES.includes(payment) ||
    (delivery === "New Address" &&
      (!String(address || "").trim() ||
        !String(city || "").trim() ||
        !String(state || "").trim() ||
        String(city).trim().length > 100 ||
        String(state).trim().length > 100 ||
        !/^\d{6}$/.test(String(pincode || "").trim()))) ||
    (delivery === "Collect at Store" &&
      (!Number.isInteger(Number(locationId)) || Number(locationId) <= 0)) ||
    (payment === "Online Payment" &&
      (typeof paymentScreenshot !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif)$/i.test(
          paymentScreenshot,
        )))
  ) {
    const error = new Error(
      delivery === "New Address" &&
      (!String(address || "").trim() ||
        !String(city || "").trim() ||
        !String(state || "").trim() ||
        String(city).trim().length > 100 ||
        String(state).trim().length > 100 ||
        !/^\d{6}$/.test(String(pincode || "").trim()))
      ? "A delivery address, city, state, and valid 6-digit pincode are required"
        : payment === "Online Payment"
        ? "Upload a valid payment screenshot before submitting"
        : "Valid items, delivery option, and payment mode are required",
    );
    error.status = 400;
    throw error;
  }
  const quantities = new Map();
  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      const error = new Error("Each item must have a valid product and quantity");
      error.status = 400;
      throw error;
    }
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }

  const pool = await getOrganizationPool(orgId);
  await ensureSubcategorySchema(pool, orgId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const requestedIds = [...quantities.keys()];
    const [products] = await connection.query(
      `SELECT p.product_id, p.product_name, p.price, p.offer_price AS offerPrice,
              p.offer_percentage AS offerPercentage,
              p.online_available AS onlineAvailable,
              p.delivery_pricing_mode AS deliveryPricingMode,
              p.delivery_origin_pincode AS deliveryOriginPincode,
              p.delivery_origin_state AS deliveryOriginState,
              p.delivery_office_charge AS deliveryOfficeCharge,
              p.delivery_over_max_charge AS deliveryOverMaxCharge,
              p.delivery_remote_min_distance_km AS deliveryRemoteMinDistanceKm,
              p.delivery_same_city_charge AS deliverySameCityCharge,
              p.delivery_nearby_city_charge AS deliveryNearbyCityCharge,
              p.delivery_other_district_charge AS deliveryOtherDistrictCharge,
              p.delivery_other_state_charge AS deliveryOtherStateCharge,
              p.delivery_remote_charge AS deliveryRemoteCharge,
              p.payment_scanner_image AS paymentScannerImage,
              p.gst_applicable AS gstApplicable,
              p.gst_percentage AS gstPercentage,
              p.stock_quantity
       FROM store_products p
       JOIN store_categories c ON c.category_id = p.category_id
       WHERE p.product_id IN (?) AND p.status = 'Active' AND c.status = 'Active'
       FOR UPDATE`,
      [requestedIds],
    );
    if (products.length !== requestedIds.length) {
      const error = new Error("One or more selected products are unavailable");
      error.status = 400;
      throw error;
    }
    if (delivery === "Collect at Store") {
      const [[location]] = await connection.execute(
        `SELECT location_id FROM store_office_locations
         WHERE location_id = ? AND status = 'Active'`,
        [locationId],
      );
      if (!location) {
        const error = new Error("Select an active StorePro office location");
        error.status = 400;
        throw error;
      }
      const [availableProducts] = await connection.query(
        `SELECT product_id FROM store_product_locations
         WHERE location_id = ? AND product_id IN (?)`,
        [locationId, requestedIds],
      );
      if (availableProducts.length !== requestedIds.length) {
        const error = new Error("One or more products are not available at the selected branch");
        error.status = 400;
        throw error;
      }
    } else if (products.some((product) => Number(product.onlineAvailable) !== 1)) {
      const error = new Error("One or more selected products are not available for online delivery");
      error.status = 400;
      throw error;
    }
    if (
      payment === "Online Payment" &&
      products.some((product) => !product.paymentScannerImage)
    ) {
      const error = new Error(
        "Online payment is not available until each product has a scanner image",
      );
      error.status = 400;
      throw error;
    }
    const lines = products.map((product) => {
      const quantity = quantities.get(Number(product.product_id));
      if (quantity > Number(product.stock_quantity)) {
        const error = new Error(`${product.product_name} does not have enough stock`);
        error.status = 409;
        throw error;
      }
      const unitPrice = getEffectivePrice(product);
      const lineTotal =
        Math.round((unitPrice * quantity + Number.EPSILON) * 100) / 100;
      const gstPercentage =
        Number(product.gstApplicable) === 1 ? Number(product.gstPercentage) : null;
      const gstAmount =
        gstPercentage === null
          ? 0
          : Math.round(
              (lineTotal * (gstPercentage / 100) + Number.EPSILON) * 100,
            ) / 100;
      return {
        ...product,
        quantity,
        unitPrice,
        lineTotal,
        gstPercentage,
        gstAmount,
      };
    });
    const code = `SPR-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const subtotal = lines.reduce((sum, item) => sum + item.lineTotal, 0);
    const gstAmount = lines.reduce((sum, item) => sum + item.gstAmount, 0);
    const deliveryDistance = null;
    const deliveryPricing = await calculateConfiguredDeliveryCharge(
      connection,
      lines.map((item) => ({
        ...item,
        deliveryPricingMode: item.deliveryPricingMode,
        deliveryOriginPincode: item.deliveryOriginPincode,
        deliveryOriginState: item.deliveryOriginState,
        deliveryOfficeCharge: item.deliveryOfficeCharge,
        deliveryOverMaxCharge: item.deliveryOverMaxCharge,
        deliveryRemoteMinDistanceKm: item.deliveryRemoteMinDistanceKm,
        deliverySameCityCharge: item.deliverySameCityCharge,
        deliveryNearbyCityCharge: item.deliveryNearbyCityCharge,
        deliveryOtherDistrictCharge: item.deliveryOtherDistrictCharge,
        deliveryOtherStateCharge: item.deliveryOtherStateCharge,
        deliveryRemoteCharge: item.deliveryRemoteCharge,
      })),
      delivery,
      city,
      state,
    );
    const deliveryCharge = deliveryPricing.deliveryCharge;
    if (
      expectedDeliveryCharge !== undefined &&
      (!Number.isFinite(Number(expectedDeliveryCharge)) ||
        Number(expectedDeliveryCharge) < 0 ||
        Math.abs(Number(expectedDeliveryCharge) - deliveryCharge) > 0.001)
    ) {
      const error = new Error(
        "Delivery pricing changed while checking out. Refresh the store and review the updated total.",
      );
      error.status = 409;
      throw error;
    }
    const total =
      Math.round((subtotal + gstAmount + deliveryCharge + Number.EPSILON) * 100) /
      100;
    const [requestResult] = await connection.execute(
      `INSERT INTO store_purchase_requests
       (request_code, employee_id, total_items, total_amount, delivery_option,
       delivery_address, delivery_city, delivery_state, delivery_pincode, payment_mode,
       payment_screenshot_path, payment_status, request_status, store_location_id,
       delivery_distance_km, delivery_charge, gst_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?)`,
      [
        code,
        String(employeeId),
        lines.reduce((sum, item) => sum + item.quantity, 0),
        total.toFixed(2),
        delivery,
        delivery === "Collect at Store" ? null : address,
        delivery === "New Address" ? String(city).trim() : null,
        delivery === "New Address" ? String(state).trim() : null,
        delivery === "New Address" ? String(pincode).trim() : null,
        payment,
        payment === "Online Payment" ? paymentScreenshot : null,
        "Pending",
        delivery === "Collect at Store" ? locationId : null,
        deliveryDistance,
        deliveryCharge.toFixed(2),
        gstAmount.toFixed(2),
      ],
    );
    for (const item of lines) {
      await connection.execute(
        `INSERT INTO store_purchase_request_items
         (request_id, product_id, product_name, quantity, unit_price, total_price,
          gst_percentage, gst_amount, delivery_rate_per_item_km)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          requestResult.insertId,
          item.product_id,
          item.product_name,
          item.quantity,
          item.unitPrice.toFixed(2),
          item.lineTotal.toFixed(2),
          item.gstPercentage,
          item.gstAmount.toFixed(2),
          "0.00",
        ],
      );
    }
    await connection.commit();
    return { id: requestResult.insertId, code };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function updateRequestStatus(
  orgId,
  requestId,
  status,
  actorId,
  remarks = null,
  deliveryEstimateDays = null,
  deliveryProvider = null,
  deliveryTrackingReference = null,
  deliveryTrackingUrl = null,
  deliveryNote = null,
) {
  if (!REQUEST_STATUSES.filter((value) => value !== "Pending").includes(status)) {
    const error = new Error("Invalid request status");
    error.status = 400;
    throw error;
  }
  const pool = await getOrganizationPool(orgId);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT request_status, delivery_option
       FROM store_purchase_requests WHERE request_id = ? FOR UPDATE`,
      [requestId],
    );
    if (!rows.length) {
      const error = new Error("Purchase request not found");
      error.status = 404;
      throw error;
    }
    const currentStatus = rows[0].request_status;
    const allowed =
      (currentStatus === "Pending" && ["Approved", "Rejected"].includes(status)) ||
      (currentStatus === "Approved" && status === "Processed") ||
      (currentStatus === "Processed" && status === "Delivered");
    if (!allowed) {
      const error = new Error(`Cannot change request from ${currentStatus} to ${status}`);
      error.status = 409;
      throw error;
    }
    let deliveryEstimate = null;
    let normalizedDeliveryProvider = null;
    let normalizedDeliveryTrackingReference = null;
    let normalizedDeliveryTrackingUrl = null;
    let normalizedDeliveryNote = null;
    if (status === "Approved") {
      const [items] = await connection.execute(
        `SELECT product_id, quantity
         FROM store_purchase_request_items WHERE request_id = ?`,
        [requestId],
      );
      for (const item of items) {
        const [result] = await connection.execute(
          `UPDATE store_products
           SET stock_quantity = stock_quantity - ?
           WHERE product_id = ? AND stock_quantity >= ?`,
          [item.quantity, item.product_id, item.quantity],
        );
        if (!result.affectedRows) {
          const error = new Error("Insufficient stock to approve this request");
          error.status = 409;
          throw error;
        }
      }
    }
    if (status === "Processed" && rows[0].delivery_option !== "Collect at Store") {
      const provider = String(deliveryProvider || "").trim();
      const trackingReference = String(deliveryTrackingReference || "").trim();
      const trackingUrl = String(deliveryTrackingUrl || "").trim();
      const note = String(deliveryNote || "").trim();
      if (!provider || provider.length > 150) {
        const error = new Error("Enter a delivery provider (up to 150 characters)");
        error.status = 400;
        throw error;
      }
      if (
        deliveryEstimateDays === null ||
        deliveryEstimateDays === undefined ||
        String(deliveryEstimateDays).trim() === "" ||
        !Number.isInteger(Number(deliveryEstimateDays)) ||
        Number(deliveryEstimateDays) < 1 ||
        Number(deliveryEstimateDays) > 365
      ) {
        const error = new Error("Enter an estimated delivery time from 1 to 365 days");
        error.status = 400;
        throw error;
      }
      if (trackingReference.length > 150 || note.length > 2000 || trackingUrl.length > 500) {
        const error = new Error("Delivery details exceed the allowed length");
        error.status = 400;
        throw error;
      }
      if (trackingUrl) {
        let parsedTrackingUrl;
        try {
          parsedTrackingUrl = new URL(trackingUrl);
        } catch {
          const error = new Error("Enter a valid delivery tracking URL");
          error.status = 400;
          throw error;
        }
        if (!["http:", "https:"].includes(parsedTrackingUrl.protocol)) {
          const error = new Error("Tracking URLs must use HTTP or HTTPS");
          error.status = 400;
          throw error;
        }
        normalizedDeliveryTrackingUrl = parsedTrackingUrl.toString();
      }
      deliveryEstimate = Number(deliveryEstimateDays);
      normalizedDeliveryProvider = provider;
      normalizedDeliveryTrackingReference = trackingReference || null;
      normalizedDeliveryNote = note || null;
    }
    await connection.execute(
      `UPDATE store_purchase_requests
       SET request_status = ?, admin_remarks = ?,
           delivery_estimate_days = CASE WHEN ? = 'Processed' THEN ? ELSE delivery_estimate_days END,
           delivery_provider = CASE WHEN ? = 'Processed' THEN ? ELSE delivery_provider END,
           delivery_tracking_reference = CASE WHEN ? = 'Processed' THEN ? ELSE delivery_tracking_reference END,
           delivery_tracking_url = CASE WHEN ? = 'Processed' THEN ? ELSE delivery_tracking_url END,
           delivery_note = CASE WHEN ? = 'Processed' THEN ? ELSE delivery_note END,
           approved_by = CASE WHEN ? = 'Approved' THEN ? ELSE approved_by END,
           approved_at = CASE WHEN ? = 'Approved' THEN CURRENT_TIMESTAMP ELSE approved_at END,
           processed_by = CASE WHEN ? = 'Processed' THEN ? ELSE processed_by END,
           processed_at = CASE WHEN ? = 'Processed' THEN CURRENT_TIMESTAMP ELSE processed_at END,
           delivered_by = CASE WHEN ? = 'Delivered' THEN ? ELSE delivered_by END,
           delivered_at = CASE WHEN ? = 'Delivered' THEN CURRENT_TIMESTAMP ELSE delivered_at END
       WHERE request_id = ?`,
      [
        status,
        remarks,
        status,
        deliveryEstimate,
        status,
        normalizedDeliveryProvider,
        status,
        normalizedDeliveryTrackingReference,
        status,
        normalizedDeliveryTrackingUrl,
        status,
        normalizedDeliveryNote,
        status,
        actorId || null,
        status,
        status,
        actorId || null,
        status,
        status,
        actorId || null,
        status,
        requestId,
      ],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  getStoreLocations,
  saveStoreLocation,
  deleteStoreLocation,
  getDeliveryConfigurations,
  saveDeliveryConfiguration,
  getDeliveryQuote,
  getCategories,
  saveCategory,
  deleteCategory,
  getProducts,
  saveProduct,
  applyCategoryPercentageOffer,
  deleteProduct,
  getRequests,
  getRequest,
  getRequestItems,
  createRequest,
  updateRequestStatus,
};