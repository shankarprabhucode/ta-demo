/*!
 * Copyright (C) Microsoft Corporation. All rights reserved.
 * This file is auto-generated. Do not modify it manually.
 * Changes to this file may be overwritten.
 */

export const dataSourcesInfo = {
  "ta_candidates": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_candidateid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_criterions": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_criterionid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_evidenceitems": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_evidenceitemid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_evidenceversions": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_evidenceversionid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_requisitions": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_requisitionid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_transition": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "ta_Transition": {
        "path": "/api/data/v9.2/ta_Transition",
        "method": "POST",
        "parameters": [
          {
            "name": "Scope",
            "in": "body",
            "required": true,
            "type": "string"
          },
          {
            "name": "TargetId",
            "in": "body",
            "required": true,
            "type": "string"
          },
          {
            "name": "Action",
            "in": "body",
            "required": true,
            "type": "string"
          },
          {
            "name": "To",
            "in": "body",
            "required": false,
            "type": "string"
          },
          {
            "name": "ActorId",
            "in": "body",
            "required": false,
            "type": "string"
          },
          {
            "name": "Source",
            "in": "body",
            "required": false,
            "type": "string"
          },
          {
            "name": "Comment",
            "in": "body",
            "required": false,
            "type": "string"
          },
          {
            "name": "CorrelationId",
            "in": "body",
            "required": false,
            "type": "string"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          }
        }
      }
    }
  },
  "whoami": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Dataverse",
    "apis": {
      "WhoAmI": {
        "path": "/api/data/v9.2/WhoAmI",
        "method": "GET",
        "parameters": [],
        "responseInfo": {
          "200": {
            "type": "object"
          }
        }
      }
    }
  }
};
