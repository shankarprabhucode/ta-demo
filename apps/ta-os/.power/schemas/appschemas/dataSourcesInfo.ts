/*!
 * Copyright (C) Microsoft Corporation. All rights reserved.
 * This file is auto-generated. Do not modify it manually.
 * Changes to this file may be overwritten.
 */

export const dataSourcesInfo = {
  "systemusers": {
    "tableId": "",
    "version": "",
    "primaryKey": "systemuserid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_activitylogs": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_activitylogid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_appbriefacknowledge": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Connector",
    "apis": {
      "Run": {
        "path": "/{connectionId}/triggers/manual/run",
        "method": "POST",
        "parameters": [
          {
            "name": "connectionId",
            "in": "path",
            "required": true,
            "type": "string"
          },
          {
            "name": "input",
            "in": "body",
            "required": true,
            "type": "object"
          },
          {
            "name": "api-version",
            "in": "query",
            "required": true,
            "type": "string"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          },
          "default": {
            "type": "object"
          }
        }
      }
    }
  },
  "ta_appcriteriadecision": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Connector",
    "apis": {
      "Run": {
        "path": "/{connectionId}/triggers/manual/run",
        "method": "POST",
        "parameters": [
          {
            "name": "connectionId",
            "in": "path",
            "required": true,
            "type": "string"
          },
          {
            "name": "input",
            "in": "body",
            "required": true,
            "type": "object"
          },
          {
            "name": "api-version",
            "in": "query",
            "required": true,
            "type": "string"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          },
          "default": {
            "type": "object"
          }
        }
      }
    }
  },
  "ta_appjddecision": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Connector",
    "apis": {
      "Run": {
        "path": "/{connectionId}/triggers/manual/run",
        "method": "POST",
        "parameters": [
          {
            "name": "connectionId",
            "in": "path",
            "required": true,
            "type": "string"
          },
          {
            "name": "input",
            "in": "body",
            "required": true,
            "type": "object"
          },
          {
            "name": "api-version",
            "in": "query",
            "required": true,
            "type": "string"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          },
          "default": {
            "type": "object"
          }
        }
      }
    }
  },
  "ta_appkitdecision": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Connector",
    "apis": {
      "Run": {
        "path": "/{connectionId}/triggers/manual/run",
        "method": "POST",
        "parameters": [
          {
            "name": "connectionId",
            "in": "path",
            "required": true,
            "type": "string"
          },
          {
            "name": "input",
            "in": "body",
            "required": true,
            "type": "object"
          },
          {
            "name": "api-version",
            "in": "query",
            "required": true,
            "type": "string"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          },
          "default": {
            "type": "object"
          }
        }
      }
    }
  },
  "ta_applications": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_applicationid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_apprecordoutcome": {
    "tableId": "",
    "version": "",
    "primaryKey": "",
    "dataSourceType": "Connector",
    "apis": {
      "Run": {
        "path": "/{connectionId}/triggers/manual/run",
        "method": "POST",
        "parameters": [
          {
            "name": "connectionId",
            "in": "path",
            "required": true,
            "type": "string"
          },
          {
            "name": "input",
            "in": "body",
            "required": true,
            "type": "object"
          },
          {
            "name": "api-version",
            "in": "query",
            "required": true,
            "type": "string"
          }
        ],
        "responseInfo": {
          "200": {
            "type": "object"
          },
          "default": {
            "type": "object"
          }
        }
      }
    }
  },
  "ta_candidates": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_candidateid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_criteriaversions": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_criteriaversionid",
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
  "ta_hiringteammembers": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_hiringteammemberid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_interviewkits": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_interviewkitid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_jdversions": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_jdversionid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_kitquestions": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_kitquestionid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_marketbriefs": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_marketbriefid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_marketdatapoints": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_marketdatapointid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_marketfindings": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_marketfindingid",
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
  "ta_resumes": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_resumeid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_scorecarditems": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_scorecarditemid",
    "dataSourceType": "Dataverse",
    "apis": {}
  },
  "ta_scorecards": {
    "tableId": "",
    "version": "",
    "primaryKey": "ta_scorecardid",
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
