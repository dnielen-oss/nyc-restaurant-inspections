# DOHMH New York City Restaurant Inspection Results — Data Dictionary

Source: NYC Open Data, <https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j>
Dataset ID: `43nn-pn8j`
CSV export: <https://data.cityofnewyork.us/api/views/43nn-pn8j/rows.csv?accessType=DOWNLOAD>

## About this Dataset

- **Published by:** Department of Health and Mental Hygiene (DOHMH)
- **Update frequency:** Daily (automated). Date made public: 7/10/2015.
- **What one row means:** one violation citation from one inspection. When an inspection results in
  more than one violation, the inspection's fields are repeated on each violation row. Inspections with
  no violations are a single row, coded in the ACTION field.

> The dataset contains every sustained or not yet adjudicated violation citation from every full or
> special program inspection conducted up to three years prior to the most recent inspection for
> restaurants and college cafeterias in an active status on the RECORD DATE (date of the data pull).
> When an inspection results in more than one violation, values for associated fields are repeated for
> each additional violation record. Establishments are uniquely identified by their CAMIS (record ID)
> number. Keep in mind that thousands of restaurants start business and go out of business every year;
> only restaurants in an active status are included in the dataset.
>
> Records are also included for each restaurant that has applied for a permit but has not yet been
> inspected and for inspections resulting in no violations. Establishments with inspection date of
> 1/1/1900 are new establishments that have not yet received an inspection. Restaurants that received
> no violations are represented by a single row and coded as having no violations using the ACTION field.
>
> Because this dataset is compiled from several large administrative data systems, it contains some
> illogical values that could be a result of data entry or transfer errors. Data may also be missing.
>
> This dataset and the information on the Health Department's Restaurant Grading website come from the
> same data source: <http://www1.nyc.gov/site/doh/services/restaurant-grades.page>

## Columns in this Dataset

| Column Name | Description | API Field Name | Data Type |
|---|---|---|---|
| CAMIS | Unique identifier for the entity (restaurant); 10-digit integer, static per restaurant permit | camis | Text |
| DBA | Name (doing business as) of the entity (restaurant); public business name, may change at discretion of restaurant owner | dba | Text |
| BORO | Borough in which the entity (restaurant) is located: 1 = MANHATTAN, 2 = BRONX, 3 = BROOKLYN, 4 = QUEENS, 5 = STATEN ISLAND, Missing. NOTE: there may be discrepancies between zip code and listed boro due to differences in an establishment's mailing address and physical location | boro | Text |
| BUILDING | Building number for establishment (restaurant) location | building | Text |
| STREET | Street name for establishment (restaurant) location | street | Text |
| ZIPCODE | Zip code of establishment (restaurant) location | zipcode | Text |
| PHONE | Phone number provided by restaurant owner/manager | phone | Text |
| CUISINE DESCRIPTION | Describes the entity (restaurant) cuisine; optional field provided by restaurant owner/manager | cuisine_description | Text |
| INSPECTION DATE | Date of inspection. NOTE: inspection dates of 1/1/1900 mean an establishment has not yet had an inspection | inspection_date | Floating Timestamp |
| ACTION | Action associated with each restaurant inspection: Violations were cited in the following area(s); No violations were recorded at the time of this inspection; Establishment re-opened by DOHMH; Establishment re-closed by DOHMH; Establishment Closed by DOHMH. Violations were cited in the following area(s) and those requiring immediate action were addressed; "Missing" = not yet inspected | action | Text |
| VIOLATION CODE | Violation code associated with an establishment (restaurant) inspection | violation_code | Text |
| VIOLATION DESCRIPTION | Violation description associated with an establishment (restaurant) inspection | violation_description | Text |
| CRITICAL FLAG | Indicator of critical violation: Critical, Not Critical, Not Applicable. Critical violations are those most likely to contribute to food-borne illness | critical_flag | Text |
| SCORE | Total score for a particular inspection; scores are updated based on adjudication results | score | Number |
| GRADE | Grade associated with the inspection: N = Not Yet Graded, A = Grade A, B = Grade B, C = Grade C, Z = Grade Pending, P = Grade Pending issued on re-opening following an initial inspection that resulted in a closure | grade | Text |
| GRADE DATE | The date when the current grade was issued to the entity (restaurant) | grade_date | Floating Timestamp |
| RECORD DATE | The date when the extract was run to produce this data set | record_date | Floating Timestamp |
| INSPECTION TYPE | A combination of the inspection program and the type of inspection performed | inspection_type | Text |
| Latitude | | latitude | Number |
| Longitude | | longitude | Number |
| Community Board | | community_board | Text |
| Council District | | council_district | Text |
| Census Tract | | census_tract | Text |
| BIN | | bin | Text |
| BBL | | bbl | Text |
| NTA | | nta | Text |
| Location | | location | Point |
