import { describe, expect, it } from "vitest";
import {
  convertData,
  detectCsvDelimiter,
  parseDataset,
} from "../src/engines/dataEngine";

const SAMPLE_ROWS = [
  { id: 1, ad: "Ayşe Yılmaz", puan: 95, aktif: true },
  { id: 2, ad: "Mehmet Demir", puan: 82.5, aktif: false },
];

describe("Data & Table Engine — bidirectional conversions", () => {
  it("auto-detects comma, semicolon, and tab delimiters accurately", () => {
    expect(detectCsvDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectCsvDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectCsvDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
  });

  it("round-trips JSON <-> CSV <-> YAML <-> SQL <-> Markdown <-> XML <-> HTML losslessly", () => {
    const jsonIn = JSON.stringify(SAMPLE_ROWS);

    // JSON -> CSV -> JSON
    const { output: csvOut } = convertData(jsonIn, "json", "csv");
    const fromCsv = parseDataset(csvOut, "csv");
    expect(fromCsv.rows).toEqual(SAMPLE_ROWS);

    // JSON -> YAML -> JSON
    const { output: yamlOut } = convertData(jsonIn, "json", "yaml");
    const fromYaml = parseDataset(yamlOut, "yaml");
    expect(fromYaml.rows).toEqual(SAMPLE_ROWS);

    // JSON -> SQL INSERT -> JSON
    const { output: sqlOut } = convertData(jsonIn, "json", "sql", {
      tableName: "ogrenciler",
    });
    expect(sqlOut).toContain("INSERT INTO ogrenciler");
    const fromSql = parseDataset(sqlOut, "sql");
    expect(fromSql.rows).toEqual(SAMPLE_ROWS);

    // JSON -> Markdown Table -> JSON
    const { output: mdOut } = convertData(jsonIn, "json", "markdown");
    expect(mdOut).toContain("| id | ad | puan | aktif |");
    const fromMd = parseDataset(mdOut, "markdown");
    expect(fromMd.rows).toEqual(SAMPLE_ROWS);

    // JSON -> XML -> JSON
    const { output: xmlOut } = convertData(jsonIn, "json", "xml");
    expect(xmlOut).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    const fromXml = parseDataset(xmlOut, "xml");
    expect(fromXml.rows).toEqual(SAMPLE_ROWS);

    // JSON -> HTML Table -> JSON
    const { output: htmlOut } = convertData(jsonIn, "json", "html");
    expect(htmlOut).toContain("<table>");
    const fromHtml = parseDataset(htmlOut, "html");
    expect(fromHtml.rows).toEqual(SAMPLE_ROWS);
  });

  it("supports column selection, row filtering, and minified JSON", () => {
    const csv = "ad;sinif;puan\nZeynep;10-A;94\nKerem;11-B;78\nElif;10-A;89";
    const { output } = convertData(csv, "csv", "json", {
      selectedColumns: ["ad", "puan"],
      filterQuery: "Elif",
      pretty: false,
    });
    expect(output).toBe('[{"ad":"Elif","puan":89}]');
  });
});
