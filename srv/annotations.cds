using BuildTrackService as service from './buildtrack-service';

// ==========================================
// PROJECTS - FIORI ANNOTATIONS
// ==========================================

annotate service.Projects with @(

    // Project header information
    UI.HeaderInfo: {
        TypeName: 'Construction Project',
        TypeNamePlural: 'Construction Projects',
        Title: {
            Value: projectName
        },
        Description: {
            Value: location
        }
    },

    // Columns displayed in the Projects list
    UI.LineItem: [
        {
            Value: projectName,
            Label: 'Project Name'
        },
        {
            Value: location,
            Label: 'Location'
        },
        {
            Value: areaSqFt,
            Label: 'Area (Sq. Ft.)'
        },
        {
            Value: numberOfFloors,
            Label: 'Number of Floors'
        },
        {
            Value: constructionQuality,
            Label: 'Construction Quality'
        },
        {
            Value: estimatedBudget,
            Label: 'Estimated Budget'
        },
        {
            Value: status,
            Label: 'Status'
        }
    ],

    // Search filters
    UI.SelectionFields: [
        projectName,
        location,
        status
    ],

    // Project details section
    UI.Facets: [
        {
            $Type: 'UI.ReferenceFacet',
            Label: 'Project Information',
            Target: '@UI.FieldGroup#ProjectDetails'
        }
    ],

    // Fields displayed on the Project Object Page
    UI.FieldGroup #ProjectDetails: {
        Data: [
            {
                Value: projectName,
                Label: 'Project Name'
            },
            {
                Value: location,
                Label: 'Location'
            },
            {
                Value: areaSqFt,
                Label: 'Area (Sq. Ft.)'
            },
            {
                Value: numberOfFloors,
                Label: 'Number of Floors'
            },
            {
                Value: constructionQuality,
                Label: 'Construction Quality'
            },
            {
                Value: estimatedBudget,
                Label: 'Estimated Budget'
            },
            {
                Value: startDate,
                Label: 'Start Date'
            },
            {
                Value: expectedEndDate,
                Label: 'Expected End Date'
            },
            {
                Value: status,
                Label: 'Project Status'
            },
            {
                Value: managerEmail,
                Label: 'Manager Email'
            }
        ]
    }

);